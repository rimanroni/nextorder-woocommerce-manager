NextOrder v2.2.0 - React Native source (Android Studio build)

JS/TS code: src/    Native Android project: android/
No EAS, no Cloudflare, no account needed to build.

1. npm install
2. Android Studio > File > Open > android folder
3. Gradle sync > Run / Build > Generate Signed APK
4. After JS changes: npx expo prebuild --platform android

Web live preview: npx expo start --web then http://localhost:19006
