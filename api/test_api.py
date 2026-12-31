"""Testa a API de ponta a ponta numa pasta temporária: python -m unittest discover api"""
import http.client
import json
import os
import shutil
import struct
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import quote

import digitacao
import sensores
import shell_windows as shell
import wallpaper_api as api


class TesteApi(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.pasta, ignore_errors=True)
        dados = self.pasta / ".api"
        for nome, valor in {"PASTA": self.pasta, "DADOS": dados, "ICONES": dados / "icones",
                            "REMOVIDOS": dados / "removidos", "IMAGENS": dados / "imagens",
                            "ICONES_ESCOLHIDOS": dados / "icones-escolhidos", "NOMES": dados / "nomes.json"}.items():
            troca = mock.patch.object(api, nome, valor)
            troca.start()
            self.addCleanup(troca.stop)
        api.ICONES.mkdir(parents=True)
        api.REMOVIDOS.mkdir()
        api.IMAGENS.mkdir()
        api.ICONES_ESCOLHIDOS.mkdir()
        api.Rotas.token = "segredo"
        self.servidor = api.Servidor(("127.0.0.1", 0), api.Rotas)
        threading.Thread(target=self.servidor.serve_forever, daemon=True).start()
        self.addCleanup(self.servidor.server_close)
        self.addCleanup(self.servidor.shutdown)
        shell.iniciar_com()
        self.notepad = Path(os.environ["WINDIR"]) / "System32" / "notepad.exe"

    def pedir(self, metodo, rota, corpo=None, token="segredo"):
        con = http.client.HTTPConnection("127.0.0.1", self.servidor.server_port, timeout=20)
        con.request(metodo, rota, None if corpo is None else json.dumps(corpo), {"X-Wallpaper-Token": token})
        resposta = con.getresponse()
        texto = resposta.read()
        con.close()
        return resposta.status, json.loads(texto) if texto else None

    def test_sem_token_nao_passa(self):
        for metodo, rota in [("GET", "/atalhos"), ("POST", "/executar/x"), ("POST", "/atalhos/procurar")]:
            self.assertEqual(self.pedir(metodo, rota, token="errado")[0], 403)
        self.assertEqual(self.pedir("GET", "/saude", token="")[0], 200)

    def test_cadastro_versao_remocao_e_restauracao(self):
        vazio = self.pedir("GET", "/atalhos")[1]
        self.assertEqual(vazio["atalhos"], [])
        self.assertEqual(api.cadastrar(self.notepad), "notepad")
        self.assertEqual(api.cadastrar(self.notepad), "notepad (2)")

        _, lista = self.pedir("GET", f"/atalhos?versao={vazio['versao']}")
        self.assertEqual([a["id"] for a in lista["atalhos"]], ["notepad (2)", "notepad"])
        self.assertTrue(all(a["icone"].startswith("data:image/png") for a in lista["atalhos"]))
        self.assertEqual(self.pedir("GET", f"/atalhos?versao={lista['versao']}")[1],
                         {"versao": lista["versao"], "igual": True})

        rota = quote("notepad (2)")
        self.assertEqual(self.pedir("DELETE", f"/atalhos/{rota}")[0], 200)
        self.assertEqual(self.pedir("DELETE", f"/atalhos/{rota}")[0], 404)
        self.assertEqual(self.pedir("POST", f"/removidos/{rota}")[1], {"ids": ["notepad (2)"]})
        self.assertEqual(self.pedir("GET", "/atalhos")[1]["versao"], lista["versao"])

    def test_cadastra_da_lista_do_windows(self):
        origem = self.pasta / "desktop"
        origem.mkdir()
        shell.criar_atalho(str(origem / "Bloco.lnk"), str(self.notepad), str(self.notepad.parent))
        (origem / "Uninstall Bloco.lnk").write_bytes(b"")
        with mock.patch.object(shell, "pasta_especial", return_value=str(origem)):
            _, r = self.pedir("GET", "/disponiveis?origem=desktop")
            self.assertEqual([i["nome"] for i in r["itens"]], ["Bloco"])
            escolha = {"origem": "desktop", "codigo": r["itens"][0]["codigo"]}
            self.assertEqual(self.pedir("POST", "/atalhos", escolha)[1], {"ids": ["Bloco"]})
            self.assertEqual(self.pedir("GET", "/disponiveis?origem=desktop")[1]["total"], 0)
            self.assertEqual(self.pedir("POST", "/atalhos", escolha)[0], 404)

    def test_executar_so_abre_cadastrados(self):
        api.cadastrar(self.notepad)
        with mock.patch.object(api.os, "startfile") as abrir:
            self.assertEqual(self.pedir("POST", "/executar/notepad")[0], 200)
            abrir.assert_called_once()
            self.assertEqual(self.pedir("POST", "/executar/..%2Fnotepad")[0], 404)
            abrir.assert_called_once()

    def test_atalho_quebrado_muda_a_versao(self):
        programa = self.pasta / "sub" / "app.exe"
        programa.parent.mkdir()
        programa.write_bytes(b"")
        api.cadastrar(programa)
        api.cadastrar(self.notepad)
        _, antes = self.pedir("GET", "/atalhos")
        self.assertEqual([a["quebrado"] for a in antes["atalhos"]], [False, False])
        programa.unlink()
        _, depois = self.pedir("GET", f"/atalhos?versao={antes['versao']}")
        self.assertEqual({a["id"]: a["quebrado"] for a in depois["atalhos"]}, {"app": True, "notepad": False})

    def test_recursos(self):
        codigo, r = self.pedir("GET", "/recursos")
        self.assertEqual(codigo, 200)
        self.assertTrue(0 <= r["cpu"] <= 100 and 0 < r["ram"]["uso"] <= 100)
        self.assertLess(r["ram"]["usada"], r["ram"]["total"])
        self.assertGreater(r["sistema"]["processos"], 5)
        self.assertGreater(r["sistema"]["threads"], r["sistema"]["processos"])
        self.assertLess(r["discos"]["C"]["usado"], r["discos"]["C"]["total"])
        self.assertNotIn("pcie", r)
        self.assertIn("pcie", self.pedir("GET", "/recursos?pcie=1")[1])

    def test_icone_escolhido(self):
        api.cadastrar(self.notepad)
        original = self.pedir("GET", "/atalhos")[1]
        with mock.patch.object(shell, "escolher_arquivos", return_value=[str(self.notepad)]):
            _, r = self.pedir("POST", "/atalhos/notepad/icone")
        self.assertTrue(r["imagem"].startswith("data:image/png"))
        png = shell._png(1, 1, b"\x01\x02\x03\xff")
        uri = api.em_data_uri(png, "image/png")
        self.assertEqual(self.pedir("PUT", "/atalhos/notepad/icone", {"png": uri})[0], 200)
        trocado = self.pedir("GET", f"/atalhos?versao={original['versao']}")[1]
        self.assertEqual((trocado["atalhos"][0]["icone"], trocado["atalhos"][0]["personalizado"]), (uri, True))
        for ruim in ("data:image/png;base64,aGVsbG8=", "data:text/html;base64,PGI+", "nada"):
            self.assertEqual(self.pedir("PUT", "/atalhos/notepad/icone", {"png": ruim})[0], 400)
        self.assertEqual(self.pedir("PUT", "/atalhos/outro/icone", {"png": uri})[0], 404)
        self.assertEqual(self.pedir("DELETE", "/atalhos/notepad/icone")[0], 200)
        self.assertEqual(self.pedir("GET", "/atalhos")[1], original)

    def test_trocar_programa_mantem_nome_e_icone(self):
        api.cadastrar(self.notepad)
        self.pedir("PUT", "/atalhos/notepad/icone", {"png": api.em_data_uri(shell._png(1, 1, b"abcd"), "image/png")})
        outro = self.pasta / "sub" / "outro.exe"
        outro.parent.mkdir()
        outro.write_bytes(b"")
        with mock.patch.object(shell, "escolher_arquivos", return_value=[str(outro)]):
            self.assertEqual(self.pedir("POST", "/atalhos/notepad/programa")[1], {"trocado": True})
        self.assertEqual(shell.destino_do_atalho(str(self.pasta / "notepad.lnk")).lower(), str(outro).lower())
        self.assertTrue((api.REMOVIDOS / "notepad.lnk").exists())
        lista = self.pedir("GET", "/atalhos")[1]["atalhos"]
        self.assertEqual([(a["id"], a["personalizado"]) for a in lista], [("notepad", True)])
        with mock.patch.object(shell, "escolher_arquivos", return_value=[]):
            self.assertEqual(self.pedir("POST", "/atalhos/notepad/programa")[1], {"trocado": False})

    def test_midia(self):
        with mock.patch.object(shell, "tecla_midia") as tecla:
            self.assertEqual(self.pedir("POST", "/midia/alternar")[0], 200)
            tecla.assert_called_once_with("alternar")
            self.assertEqual(self.pedir("POST", "/midia/desligar")[0], 404)
            tecla.assert_called_once()

    def test_imagem_escolhida_e_servida_sem_token(self):
        foto = self.pasta / "foto.PNG"
        foto.write_bytes(b"conteudo")
        with mock.patch.object(shell, "escolher_arquivos", return_value=[str(foto)]):
            codigo, r = self.pedir("POST", "/imagens/procurar")
        self.assertEqual(codigo, 200)
        self.assertTrue(r["uri"].startswith("file:///"))
        con = http.client.HTTPConnection("127.0.0.1", self.servidor.server_port, timeout=20)
        con.request("GET", f"/imagens/{r['arquivo']}")
        resposta = con.getresponse()
        self.assertEqual((resposta.status, resposta.getheader("Content-Type"), resposta.read()),
                         (200, "image/png", b"conteudo"))
        con.close()
        self.assertEqual(self.pedir("GET", "/imagens/..%2Ftoken.txt")[0], 404)
        texto = self.pasta / "nota.txt"
        texto.write_text("x")
        with mock.patch.object(shell, "escolher_arquivos", return_value=[str(texto)]):
            self.assertEqual(self.pedir("POST", "/imagens/procurar")[0], 400)
        with mock.patch.object(shell, "escolher_arquivos", return_value=[]):
            self.assertEqual(self.pedir("POST", "/imagens/procurar")[1], {"arquivo": None})

    def test_limpeza_so_apaga_imagem_antiga_fora_de_uso(self):
        usada, velha, nova = (api.IMAGENS / f"{c * 32}.png" for c in "abc")
        for imagem in (usada, velha, nova):
            imagem.write_bytes(b"x")
        for imagem in (usada, velha):
            os.utime(imagem, (0, 0))
        api.limpar_imagens()  # sem os layouts, não apaga nada
        self.assertTrue(velha.exists())
        api.gravar_layout("principal", {"imagens": [{"arquivo": usada.name}]})
        api.gravar_layout("vertical", {})
        api.limpar_imagens()
        self.assertEqual([i.exists() for i in (usada, velha, nova)], [True, False, True])

    def test_nome_do_atalho(self):
        api.cadastrar(self.notepad)
        antes = self.pedir("GET", "/atalhos")[1]
        self.assertEqual(self.pedir("PUT", "/atalhos/notepad/nome", {"nome": "  Minhas  anotações "})[0], 200)
        depois = self.pedir("GET", f"/atalhos?versao={antes['versao']}")[1]["atalhos"][0]
        self.assertEqual((depois["id"], depois["nome"], depois["original"]), ("notepad", "Minhas anotações", "notepad"))
        self.assertEqual(self.pedir("PUT", "/atalhos/notepad/nome", {"nome": ""})[0], 200)
        self.assertEqual(self.pedir("GET", "/atalhos")[1]["versao"], antes["versao"])
        self.assertEqual(self.pedir("PUT", "/atalhos/notepad/nome", {"nome": 1})[0], 400)
        self.assertEqual(self.pedir("PUT", "/atalhos/outro/nome", {"nome": "x"})[0], 404)

    def digitar(self, corpo, teclas=()):
        """Abre uma edição sem tomar o foco de verdade e manda teclas direto para o campo."""
        self.foco = True
        for nome, troca in {"focar": lambda _: None, "com_foco": lambda _: self.foco}.items():
            p = mock.patch.object(digitacao, nome, troca)
            p.start()
            self.addCleanup(p.stop)
        codigo, r = self.pedir("POST", "/digitacao", {"limite": 60, "inicio": 0, "fim": 0, **corpo})
        self.assertEqual(codigo, 200)
        for mensagem, tecla in teclas:
            digitacao.user32.PostMessageW(digitacao.atual.janela, mensagem, tecla, 1)
        return r

    def ate(self, r, condicao):
        for _ in range(20):
            if condicao(r):
                return r
            r = self.pedir("GET", f"/digitacao/{r['id']}?versao={r['versao']}")[1]
        self.fail(r)

    def test_digitacao(self):
        CHAR, KEY = digitacao.WM_CHAR, digitacao.WM_KEYDOWN
        r = self.digitar({"texto": "Olá 😀 mundo", "inicio": 0, "fim": 3}, [(CHAR, ord("É"))])
        r = self.ate(r, lambda r: r["texto"].startswith("É"))
        self.assertEqual((r["texto"], r["inicio"], r["fim"]), ("É 😀 mundo", 1, 1))
        self.pedir("PUT", f"/digitacao/{r['id']}", {"inicio": 4, "fim": 10})  # o emoji vale 2 posições
        r = self.ate(r, lambda r: r["fim"] == 10)
        digitacao.user32.PostMessageW(digitacao.atual.janela, KEY, 13, 1)
        r = self.ate(r, lambda r: r["estado"] != "digitando")
        self.assertEqual((r["estado"], r["texto"]), ("enter", "É 😀 mundo"))

    def test_digitacao_varias_linhas_e_foco(self):
        CHAR = digitacao.WM_CHAR
        r = self.digitar({"texto": "um\ndois", "varias_linhas": True, "inicio": 7, "fim": 7}, [(CHAR, 13), (CHAR, ord("x"))])
        r = self.ate(r, lambda r: r["texto"].endswith("x"))
        self.assertEqual((r["texto"], r["inicio"]), ("um\ndois\nx", 9))
        self.foco = False
        r = self.ate(r, lambda r: r["estado"] != "digitando")
        self.assertEqual((r["estado"], r["texto"]), ("fora", "um\ndois\nx"))
        self.assertEqual(self.pedir("GET", "/digitacao/outra")[0], 404)

    def test_temperatura_da_cpu(self):
        def leitura(tipo, nome, valor):
            return struct.pack("<III128s128s16sdddd", tipo, 0, 0, nome, nome, b"C", valor, 0, 0, 0)
        leituras = [leitura(1, b"Core 0", 70), leitura(1, b"CPU Package", 61.6), leitura(2, b"CPU Package", 1.2)]
        dados = struct.pack("<4sIIqIIIIII", b"SiWH", 2, 1, 0, 0, 0, 0, 44, len(leituras[0]), 3) + b"".join(leituras)
        with mock.patch.object(sensores, "_memoria", lambda nome: dados if nome == sensores.HWINFO else None):
            self.assertEqual(sensores.cpu(), 62)
        core = bytearray(2690)
        struct.pack_into("<I", core, 1024, 100)
        struct.pack_into("<II", core, 1536, 2, 1)
        struct.pack_into("<2f", core, 1544, 50, 42)
        core[2685] = 1
        with mock.patch.object(sensores, "_memoria", lambda nome: bytes(core) if nome == sensores.CORE_TEMP else None), \
                mock.patch.object(sensores, "_gadget", lambda: None):
            self.assertEqual(sensores.cpu(), 58)

    def test_volume(self):
        codigo, som = self.pedir("GET", "/volume")
        self.assertEqual(codigo, 200)
        self.assertTrue(all(0 <= a["volume"] <= 100 and "caminho" not in a for a in som["apps"]))
        with mock.patch.object(api.volume, "mudar", return_value=True) as mudar:
            self.assertEqual(self.pedir("PUT", "/volume/geral", {"volume": 40})[0], 200)
            mudar.assert_called_once_with("geral", 40, None)
            for ruim in ({"volume": 101}, {"volume": "1"}, {"volume": True}, {"mudo": 1}):
                self.assertEqual(self.pedir("PUT", "/volume/geral", ruim)[0], 400)
        self.assertEqual(self.pedir("PUT", "/volume/naoexiste", {"mudo": True})[0], 404)

    def test_layout(self):
        self.assertEqual(self.pedir("GET", "/layout/vertical")[1], {"layout": None})
        self.assertEqual(self.pedir("PUT", "/layout/vertical", {"a": "ç"})[0], 200)
        self.assertEqual(self.pedir("GET", "/layout/vertical")[1], {"layout": {"a": "ç"}})
        self.assertEqual(self.pedir("PUT", "/layout/outra", {})[0], 404)
        self.assertEqual(self.pedir("PUT", "/layout/principal-2", {"b": 1})[0], 200)
        self.assertEqual(self.pedir("GET", "/layout/principal-2")[1], {"layout": {"b": 1}})
        self.assertEqual(self.pedir("GET", "/layout/principal")[1], {"layout": None})
        self.assertEqual(self.pedir("PUT", "/layout/principal-9", {})[0], 404)
        self.assertEqual(self.pedir("PUT", "/layout/vertical", [1])[0], 400)


if __name__ == "__main__":
    unittest.main()
