# Bedrock Inspector

**[Try in English](https://smalljerrymouse.github.io/bedrock-inspector/#en)** · [Download offline](https://github.com/Smalljerrymouse/bedrock-inspector/releases/tag/v0.6.2) · [简体中文](README.md) · [MIT](LICENSE) · [Contributing](CONTRIBUTING.md) · [Privacy](SECURITY.md)

Inspect Minecraft Bedrock add-ons locally. Check cross-pack references, preview removal, compare upgrades and plan production for up to 16 targets. The tool never uploads your packs, edits your files or runs add-on scripts.

## Try one example

- [Preview pack removal](https://smalljerrymouse.github.io/bedrock-inspector/#preview-en). Disable Town and find which item still references its bowl. Use **Restore all** to undo the preview.
- [Find competing recipes](https://smalljerrymouse.github.io/bedrock-inspector/#recipe-en). Filter recipes and compare two `recipes/cup.json` files. Both use three bamboo but produce different items.
- [Plan a production run](https://smalljerrymouse.github.io/bedrock-inspector/#plan-en). Calculate the cost of nine boxes and three sheets of paper. Compare **Fewer materials** with **Fewer batches**.

![Inspect a recipe in the fictional sample](docs/recipe-en.png)

## Bring your own packs

1. Open the web app in desktop Chrome or Edge. For offline use, select **Save offline** or download `Bedrock-Inspector-0.6.2.html` from Releases. The same file is in [dist](dist/Bedrock-Inspector.html). Switch languages in the header. The browser stores only your language preference. Source names, paths, CLI and JSON output stay in their original language.
2. Drag .mcpack, .mcaddon or .zip files onto the page, or add folders and world pack lists. Check coverage and dependencies. A guided example opens in another tab when you have work in progress.
3. Review warnings in context. Back up worlds and test changes on copies. Production planning compares up to 96 routes per side and does not guarantee an optimum.
4. Use **Feedback** for missed issues and suggestions, or review a finding directly. No message is sent automatically. Review the draft, copy it and paste it into a comment or [public issue](https://github.com/Smalljerrymouse/bedrock-inspector/issues/new). Never attach private packs, worlds or raw reports.

## CLI

Use Node.js 22 or newer. No install step is needed in the source directory.

~~~sh
node cli.js --help
node cli.js --json ./example.mcaddon
node cli.js --preview 2 ./base.mcpack ./extra.mcpack
node cli.js --compare ./old.mcpack --to ./new.mcpack
node cli.js --plan demo:box --count 9 --plan demo:paper --count 3 --optimize materials ./example.mcaddon
~~~

Replace the example paths and IDs with your own. Exit codes are 0 for a completed run with no error-level findings, 1 for detected errors, and 2 for an invalid call or an interrupted scan. Inspect coverage, truncation and the plan status separately. For reproducible inputs run `python -B tests/integration.py` and use [the workshop commands](README.md#开发者).

## Limitations

The tool does not execute pack scripts, load worlds or predict in-game load order. Back up your world before making changes. Missing external references may be supplied by the game or a dependency. Some recipe layouts and conditional sources cannot be resolved statically. See [testing](TESTING.md) and [vanilla reference scope](docs/vanilla.md).

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
