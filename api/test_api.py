"""Testa a API de ponta a ponta numa pasta temporária: python -m unittest discover api"""
import http.client
import json
import os
import shutil
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import quote

import shell_windows as shell
import wallpaper_api as api


class TesteApi(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.pasta, ignore_errors=True)
        dados = self.pasta / ".api"
        for nome, valor in {"PASTA": self.pasta, "DADOS": dados, "ICONES": dados / "icones",
                            "REMOVIDOS": dados / "removidos"}.items():
            troca = mock.patch.object(api, nome, valor)
            troca.start()
            self.addCleanup(troca.stop)
        api.ICONES.mkdir(parents=True)
        api.REMOVIDOS.mkdir()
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

    def test_layout(self):
        self.assertEqual(self.pedir("GET", "/layout/vertical")[1], {"layout": None})
        self.assertEqual(self.pedir("PUT", "/layout/vertical", {"a": "ç"})[0], 200)
        self.assertEqual(self.pedir("GET", "/layout/vertical")[1], {"layout": {"a": "ç"}})
        self.assertEqual(self.pedir("PUT", "/layout/outra", {})[0], 404)
        self.assertEqual(self.pedir("PUT", "/layout/vertical", [1])[0], 400)


if __name__ == "__main__":
    unittest.main()
