# Formulare România

Aplicație web statică pentru completarea ușoară a formularelor oficiale. Utilizatorul răspunde la întrebări,
iar aplicația scrie răspunsurile pe PDF-ul original. Totul se întâmplă în browser: datele nu sunt trimise nicăieri
și sunt păstrate doar cât timp fila este deschisă (`sessionStorage`).

Formular disponibil: **cererea pentru indemnizația de creștere a copilului** (Anexa 1 la HG 52/2011, varianta DAS Iași 2021).

## Dezvoltare

```bash
npm install
```

```bash
npm run dev
```

`npm test` rulează testele, `npm run build` generează site-ul în `dist/`, care poate fi găzduit pe orice server de fișiere statice.

## Structură

- `src/forms/<formular>/form.ts`: întrebările, condițiile de afișare și câmpul din PDF pentru fiecare răspuns
- `src/forms/<formular>/template.pdf`: PDF-ul original, nemodificat
- `src/forms/<formular>/layout.json`: poziția căsuțelor, generată cu `tools/build_layout.py`
- `src/core/`: logica comună (vizibilitate, validări, scrierea în PDF)
- `src/main.ts`: interfața, generată din `form.ts`
