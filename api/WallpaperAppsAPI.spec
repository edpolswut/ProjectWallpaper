# Pasta em vez de arquivo único: o .exe único descompactava tudo em %TEMP% a cada abertura.
a = Analysis(
    ['wallpaper_api.py'],
    pathex=['.'],
    excludes=['tkinter', 'unittest', 'pydoc', 'ssl', '_ssl', 'lzma', '_lzma', 'bz2', '_bz2', 'sqlite3',
              'multiprocessing', 'asyncio', 'win32com', 'pythoncom', 'pywintypes', 'win32api', 'PIL', 'numpy', '_hashlib', '_decimal', '_wmi'],
)
exe = EXE(PYZ(a.pure), a.scripts, exclude_binaries=True, name='WallpaperAppsAPI', console=False, upx=False)
coll = COLLECT(exe, a.binaries, a.datas, name='WallpaperAppsAPI', upx=False)
