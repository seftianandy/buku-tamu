BUKU TAMU - AGENT PRINTER ANTREAN
=================================

Agent ini berjalan di komputer yang terhubung ke printer thermal (komputer kiosk).
Ia mengambil perintah cetak dari server Buku Tamu dan mencetaknya secara lokal.
Panduan lengkap (Windows, macOS, Linux) ada di halaman admin: menu "Printer agent".

Ringkas:
1. Pasang Node.js 18 atau lebih baru (https://nodejs.org).
2. Ekstrak folder ini, buka config.json, atur bagian "printer":
   - type "network": printer jaringan -> isi host dan port (biasanya 9100)
   - type "system" : printer terpasang di OS -> isi name (nama printer)
   - type "console": hanya uji, struk tampil di layar
   - paperWidth: 32 untuk kertas 58mm, 48 untuk kertas 80mm
3. Uji cetak:        node agent.js --test
4. Jalankan manual:  node agent.js
5. Pasang service:   install-linux.sh | install-macos.sh | install-windows.ps1
