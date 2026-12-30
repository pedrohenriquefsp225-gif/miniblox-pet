#!/bin/bash
# Monta o APK sem o Android Studio: aapt, javac, dx, zipalign e apksigner.
set -e
cd "$(dirname "$0")"; J=/usr/lib/android-sdk/platforms/android-23/android.jar; unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
rm -rf out && mkdir -p out/classes out/assets
NODE_PATH=../pc/node_modules ../pc/node_modules/.bin/esbuild src/main.js --bundle --format=esm --minify --outfile=web/pet.js --log-level=warning
cp -r web out/assets/web && cp ../pc/LICENSE out/assets/web/LICENCA-GPLv3.txt
mkdir -p out/assets/fonte && cp -r src java AndroidManifest.xml build.sh res out/assets/fonte/ && mkdir -p out/assets/fonte/pc && cp -r ../pc/ui ../pc/package.json out/assets/fonte/pc/ && cp ../pc/src/brain.js out/assets/fonte/pc/
javac -nowarn -source 8 -target 8 -bootclasspath $J -d out/classes $(mkdir -p out/gen && aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -I $J >/dev/null; find java out/gen -name '*.java') 2>&1 | grep -v "^warning\|^Note\|warnings$" || true
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/classes
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I $J -F out/a.apk >/dev/null
(cd out && unzip -qo a.apk AndroidManifest.xml && python3 - <<'P'
b=open('AndroidManifest.xml','rb').read();a,n=bytes.fromhex('ea040101'),bytes.fromhex('f7040101')
assert b.count(a)==1 and b.count(n)==0; open('AndroidManifest.xml','wb').write(b.replace(a,n))
P
aapt remove a.apk AndroidManifest.xml >/dev/null; aapt add a.apk AndroidManifest.xml classes.dex >/dev/null)
zipalign -f -p 4 out/a.apk out/b.apk
K=chave/zanza.jks; if [ ! -f $K ]; then mkdir -p chave; head -c 18 /dev/urandom | base64 | tr -d '/+=' > chave/senha.txt; keytool -genkeypair -keystore $K -alias zanza -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Zanza" -storepass "$(cat chave/senha.txt)" -keypass "$(cat chave/senha.txt)" 2>/dev/null; fi
apksigner sign --ks $K --ks-key-alias zanza --ks-pass file:chave/senha.txt --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out out/MiniBloxPet.apk out/b.apk
apksigner verify --verbose --min-sdk-version 26 out/MiniBloxPet.apk | head -5; ls -la out/MiniBloxPet.apk
