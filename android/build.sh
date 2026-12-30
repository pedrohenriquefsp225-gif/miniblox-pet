#!/bin/bash
# Monta o APK sem o Android Studio: aapt, javac, dx, zipalign e apksigner.
set -e
cd "$(dirname "$0")"; J=/usr/lib/android-sdk/platforms/android-23/android.jar; unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
rm -rf out web/ui && mkdir -p out/classes out/assets
NODE_PATH=../app/node_modules ../app/node_modules/.bin/esbuild pet=src/main.js room=src/room-main.js panel=src/panel.js --bundle --format=esm --minify --outdir=web/ui --log-level=warning
cp -r web out/assets/web && cp ../app/LICENSE out/assets/web/LICENCA-GPLv3.txt
mkdir -p out/assets/fonte && cp -r src java AndroidManifest.xml build.sh res out/assets/fonte/ && mkdir -p out/assets/fonte/pc && cp -r ../app/ui ../app/package.json out/assets/fonte/pc/ && cp ../app/src/brain.js out/assets/fonte/pc/
javac -nowarn -source 8 -target 8 -bootclasspath $J -d out/classes $(mkdir -p out/gen && aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -I $J >/dev/null; find java out/gen -name '*.java') 2>&1 | grep -v "^warning\|^Note\|warnings$" || true
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/classes
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I $J -F out/a.apk >/dev/null
python3 - <<'P'
# Troca o atributo no manifesto (ver AndroidManifest.xml), junta o codigo e regrava o pacote limpo para o zipalign.
import zipfile
a,n=bytes.fromhex('ea040101'),bytes.fromhex('f7040101')
with zipfile.ZipFile('out/a.apk') as old, zipfile.ZipFile('out/c.apk','w') as new:
    for i in old.infolist():
        b=old.read(i)
        if i.filename=='AndroidManifest.xml': assert b.count(a)==1 and b.count(n)==0; b=b.replace(a,n)
        z=zipfile.ZipInfo(i.filename,(2020,1,1,0,0,0)); z.compress_type=i.compress_type; new.writestr(z,b)
    z=zipfile.ZipInfo('classes.dex',(2020,1,1,0,0,0)); z.compress_type=zipfile.ZIP_DEFLATED; new.writestr(z,open('out/classes.dex','rb').read())
P
zipalign -f -p 4 out/c.apk out/b.apk
K=chave/zanza.jks; if [ ! -f $K ]; then mkdir -p chave; head -c 18 /dev/urandom | base64 | tr -d '/+=' > chave/senha.txt; keytool -genkeypair -keystore $K -alias zanza -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Zanza" -storepass "$(cat chave/senha.txt)" -keypass "$(cat chave/senha.txt)" 2>/dev/null; fi
apksigner sign --ks $K --ks-key-alias zanza --ks-pass file:chave/senha.txt --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out out/MiniBloxPet.apk out/b.apk
apksigner verify --verbose --min-sdk-version 26 out/MiniBloxPet.apk | head -5; ls -la out/MiniBloxPet.apk
