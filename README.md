# MobiPrimo (Android)

## GitHub par APK banana
1. Naya repo banayein. Zip extract karke `MobiPrimo` folder ke ANDAR ki sab cheezein upload karein.
2. `.github` folder hidden hota hai. Upload na ho to: Add file > Create new file > naam `.github/workflows/build.yml`, content paste, Commit.
3. Actions tab > Build APK (ya Run workflow) > green hone par Artifacts se `MobiPrimo-apk` download, extract, install.

## PC / Tally
1. F1 > Settings > Connectivity: TallyPrime acts as = Both, Port 9000. Company khuli rakhein.
2. Phone aur PC ek hi Wi-Fi par. PC IP: `ipconfig` (IPv4).
3. Admin CMD: `netsh advfirewall firewall add rule name="Tally9000" dir=in action=allow protocol=TCP localport=9000 profile=private`
4. Tally port par password nahi hota: sirf apne bharose wale Wi-Fi par chalayein, internet par port forward na karein.

## AI
Gemini: aistudio.google.com se free key lekar Settings mein daalein (free tier data Google use kar sakta hai).
Ollama (offline): PC par `setx OLLAMA_HOST 0.0.0.0`, Ollama restart, port 11434 allow karein, Gemini key khali rakhein.

## Dhyan
Pehle TEST company par chalayein. APK project ki fixed debug.keystore se sign hota hai, isliye update purane app ke upar install ho sakta hai. Repo private rakhein.


## Bahar se Tally (VPN)
PC aur phone dono par Tailscale install karke ek hi account se login karein. App Settings ke Tally URL mein PC ka Tailscale IP daalein: http://IP:9000. PC aur TallyPrime chalu rehne chahiye. Port 9000 ko router se internet par kabhi forward na karein.
