# Martinův receptář

Osobní webová aplikace pro správu oblíbených receptů. Běží na Railway, data jsou uložena v PostgreSQL. Recepty si může prohlížet kdokoli, upravovat je jen přihlášený admin — nebo Claude přes MCP konektor.

## Spuštění

### Požadavky
- Node.js 20+
- PostgreSQL (pro vývoj samostatná databáze, nikdy ne produkční)

### Proměnné prostředí (`.env`)

| Proměnná | Význam |
|---|---|
| `DATABASE_URL` | Připojení k PostgreSQL |
| `ADMIN_PASSWORD` | Heslo pro přihlášení do administrace |
| `SESSION_SECRET` | Klíč pro šifrování session (min. 32 znaků) |
| `MCP_TOKEN` | Tajný token pro MCP konektor (min. 32 znaků; bez něj je MCP vypnuté) |

Náhodný token/klíč vygenerujete příkazem `openssl rand -base64 48`.

### Instalace a první spuštění

```bash
# Instalace závislostí
npm install

# Vytvoření / aktualizace tabulek
npm run db:push

# Spuštění vývojového serveru
npm run dev
```

Aplikace bude dostupná na **http://localhost:3000**

### Správa databáze (volitelné)

```bash
# Vizuální prohlížeč databáze v prohlížeči
npm run db:studio
```

## Funkce

- **Přehled receptů** — seznam s filtrováním (vaření / pečení) a fulltext vyhledáváním
- **Detail receptu** — suroviny, postup, kategorie, porce, štítky, oblíbené; zdroj receptu vidí jen admin
- **Štítky** — volné tagy (rychlé, vegetariánské, …), hledá se i podle nich
- **Přidání a úprava** — formulář, mazání
- **Oblíbené** — označení hvězdičkou, filtr
- **Tisk** — čistá tisková verze bez navigace (tlačítko na stránce receptu)
- **Import z URL** — automatické načtení receptu z webové stránky
- **Import z PDF** — extrakce textu z PDF souboru
- **Import z fotky** — OCR rozpoznávání textu (lokálně, bez internetu)
- **MCP konektor pro Claude** — hledání, ukládání, úpravy a mazání receptů z aplikace Claude (i v mobilu)

## Import receptu

### Z URL adresy
1. Přejděte na **Import** v navigaci
2. Vložte URL adresu receptu
3. Aplikace načte stránku a pokusí se rozpoznat název, suroviny a postup
4. Zkontrolujte a upravte předvyplněný formulář
5. Uložte recept

Nejlépe funguje na stránkách, které používají schema.org markup (většina moderních kuchařských webů: Recepty.cz, Toprecepty.cz, Apetit.cz aj.).

### Z PDF souboru
1. Zvolte záložku **Z fotky / PDF**
2. Nahrajte PDF soubor
3. Aplikace extrahuje text a pokusí se ho rozdělit na sekce
4. Upravte a uložte

Nejlépe funguje na PDF s jasně označenými sekcemi „Suroviny" a „Postup".

### Z fotky (OCR)
1. Zvolte záložku **Z fotky / PDF**
2. Nahrajte fotku (JPG, PNG)
3. OCR rozpozná text, výsledek zkontrolujte a uložte

OCR běží lokálně pomocí knihovny Tesseract.js — nepřenáší žádná data na internet. Přesnost závisí na kvalitě fotky.

> **Poznámka:** Import není stoprocentně přesný. Vždy zkontrolujte výsledek před uložením.

## Claude (MCP konektor)

Receptář má MCP server na adrese `https://<vaše-doména>/api/mcp`. Claude pak umí:

- odpovědět „v receptáři máš tuhle boloňskou“ (hledání podle názvu, surovin, štítků),
- uložit recept z konverzace („dej mi tenhle recept do receptáře“),
- upravit recept, označit ho jako oblíbený, smazat ho (před smazáním se zeptá),
- načíst recept z webové adresy a po kontrole ho uložit.

### Připojení

1. Na Railway nastavte proměnnou `MCP_TOKEN` (např. `openssl rand -base64 48`) a nasaďte.
2. Na [claude.ai](https://claude.ai) otevřete **Customize → Connectors → + Add → Add custom connector**.
3. Jako URL zadejte `https://<vaše-doména>/api/mcp`.
4. Jako hlavičku zadejte `Authorization` s hodnotou `Bearer <MCP_TOKEN>`.
5. Konektor se objeví i v mobilní aplikaci Claude; v konverzaci ho zapněte v nabídce nástrojů.

Tip: v nastavení Claude do osobních preferencí přidejte „U otázek na vaření nejdřív prohledej receptář.“

Token má práva admina — nikomu ho nedávejte. Při úniku stačí na Railway vygenerovat nový.

## Kde jsou data?

V databázi PostgreSQL na Railway (proměnná `DATABASE_URL`). Zálohu udělá `pg_dump`.
Skript `scripts/export-recipes.mjs` slouží k jednorázovému převodu ze staré SQLite verze (`prisma/dev.db`).

## Další rozvoj

Možná rozšíření do budoucna:

- **Fotky receptů** — nahrávání vlastní fotografie k receptu
- **Plánování jídel** — týdenní jídelníček
- **Nákupní seznam** — generování z ingrediencí receptů
- **Sdílení** — export do PDF nebo sdílení přes odkaz
- **Lepší OCR / AI import** — napojení na Claude API pro přesnější rozpoznávání receptů z fotek a PDF

## Tech stack

| Vrstva | Technologie |
|--------|-------------|
| Framework | Next.js 15 (App Router) + React 19 |
| Databáze | PostgreSQL přes Prisma ORM |
| Přihlášení | iron-session (jeden admin) |
| MCP server | mcp-handler + @modelcontextprotocol/server, validace zod |
| Styling | Tailwind CSS |
| Import PDF | pdf-parse |
| Import fotky | Tesseract.js (lokální OCR) |
| Import URL | Cheerio (HTML parser) |
