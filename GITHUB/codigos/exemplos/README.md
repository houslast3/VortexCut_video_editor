# Exemplos copiáveis e gerador de vídeos

Esta pasta contém exemplos independentes e o código-fonte que gera os vídeos de
demonstração. Os MP4s em `../../media/demo/` são apenas resultados gerados. O código
do editor completo está na pasta acima.

## Gerar os vídeos de demonstração

Requisitos: Python 3.10 ou superior. Os comandos abaixo funcionam no Windows e criam
um ambiente virtual local a esta pasta:

```powershell
cd GITHUB\codigos\exemplos
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe gerar_videos_demo.py
```

O script grava três clipes abstratos e o showreel em `GITHUB\media\demo\`. Para
ativar o ambiente virtual antes de executar outros comandos:

```powershell
.\.venv\Scripts\Activate.ps1
python gerar_videos_demo.py
```

No Prompt de Comando (`cmd.exe`), a ativação equivalente é:

```bat
.venv\Scripts\activate.bat
python gerar_videos_demo.py
```

`imageio-ffmpeg` instala o FFmpeg usado pelo Python; não é necessário instalar o
FFmpeg globalmente. As versões geradas são 1280×720, 24 fps e sem áudio. Os arquivos
existentes no diretório de saída serão substituídos.

## Copiar os efeitos JavaScript para o VortexCut

Copie cada `.js` para a pasta de usuário da categoria indicada no nome do arquivo:

```text
%APPDATA%\VortexCut\effects\video\
%APPDATA%\VortexCut\effects\transition\
%APPDATA%\VortexCut\effects\text\
```

Crie a pasta da categoria se ela ainda não existir e reinicie o VortexCut. Os módulos
são JavaScript puro: não usam `npm`, `require`, `import` de bibliotecas ou APIs Node.

- [`efeito-brilho.js`](efeito-brilho.js) — desenha um brilho pulsante sobre o vídeo.
- [`transicao-iris.js`](transicao-iris.js) — revela o segundo clipe dentro de uma íris.
- [`texto-titulo.js`](texto-titulo.js) — título e subtítulo animados em Canvas.

Para mudar a intensidade, duração e outros controles, edite os `params` do módulo.
Para criar outros efeitos ou consultar o contrato completo, veja
[`docs/EFFECT_API.md`](../docs/EFFECT_API.md) e a seção de efeitos do
[`README principal`](../../README.md).

## Arquivos-fonte

- [`gerar_videos_demo.py`](gerar_videos_demo.py) — geração procedural dos vídeos.
- [`requirements.txt`](requirements.txt) — bibliotecas Python necessárias.
