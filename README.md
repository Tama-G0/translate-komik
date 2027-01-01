# Panelku

Aplikasi penerjemah komik. Impor halaman komik (JPG, PNG, WebP, ZIP, atau CBZ), lalu AI membaca teks di balon, menghapusnya, dan menulis terjemahannya dengan huruf komik yang bisa disunting.

## Isi repo

| Folder | Isi |
| --- | --- |
| `panelku/` | Aplikasi web: editor, penghapusan teks, dan ekspor |
| `panelku-windows/` | Pembungkus Electron untuk membuat `Panelku.exe` |

Kedua folder harus tetap bersebelahan, karena build Windows menyalin isi `panelku/`.

## Versi web

Terjemahan otomatis di versi web hanya berjalan saat aplikasi dibuka sebagai artifact di claude.ai. Di server web biasa, editornya terbuka tetapi AI-nya tidak tersedia.

## Versi Windows

Butuh [Node.js](https://nodejs.org) versi 22 ke atas.

```sh
cd panelku-windows
npm install
npm start      # menjalankan aplikasi
npm run exe    # membuat release/Panelku.exe
```

Versi ini memakai kunci API Google Gemini atau Claude milikmu sendiri. Masukkan kuncinya lewat Pengaturan di dalam aplikasi. Kunci disimpan terenkripsi di komputermu, jadi jangan menaruhnya di repo ini.
