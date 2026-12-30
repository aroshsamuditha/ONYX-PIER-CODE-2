# ONYX MD Pair Site

[ONYX MD](https://github.com/aroshsamuditha/ONYX-MD-V2) bot එකට `SESSION_ID` එක හදන site එක.

1. Number එක දෙනවා, නැත්නම් QR එක scan කරනවා.
2. WhatsApp → Linked devices එකෙන් link කරනවා.
3. `ONYX~...` Session ID එක ඒ WhatsApp එකේම තමන්ගේ chat එකට එනවා.

Login එක Session ID එක ඇතුළෙම තියෙන නිසා Mega account එකක් ඕන නෑ. Server එකේ තියෙන තාවකාලික files වැඩේ ඉවර වුණ ගමන් මැකෙනවා.

## Run කරන්න

```bash
npm install
npm start      # http://localhost:8000
npm test
```

## Render එකේ free host කරන්න

Render → New → Blueprint → මේ repo එක තෝරන්න. `render.yaml` එකෙන් ඔක්කොම හැදෙනවා, variables ඕන නෑ. Free plan එකේ site එක sleep වෙලා තිබුණොත් මුලින්ම load වෙන්න විනාඩියක් විතර යනවා.

## Settings (optional)

| නම | විස්තරය |
|---|---|
| `PORT` | Default 8000 |
| `MAX_JOBS` | එකවර pair කරන්න පුළුවන් ගණන. Default 10 |
