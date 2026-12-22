# Bedrock Inspector

[简体中文](README.md) · [MIT](LICENSE) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Inspect Minecraft Bedrock add-ons locally. Check references across packs, preview removal, compare versions and plan production for up to 16 targets. No account, network service, game installation or package manager is required to open the tool. The interface and diagnostic messages are in Simplified Chinese.

## Start in a browser

1. Download `Bedrock-Inspector-0.6.1.html` from Releases, or use [dist/Bedrock-Inspector.html](dist/Bedrock-Inspector.html) from the source archive. Open the saved file in a current desktop Edge or Chrome.
2. Select **试用示例** to explore synthetic data. **添加模组** accepts .mcpack, .mcaddon and .zip files. **添加文件夹** reads an extracted folder. You may add world pack lists separately.
3. **检查范围与依赖** summarizes coverage, dependencies and known vanilla references. **卸载预演** simulates removing packs in memory. **升级差异** compares two independent sets of inputs.
4. Use **生产计划与材料成本** for batch planning. **优先省材料** compares raw units. **优先少做几批** compares batch counts. The optimizer evaluates up to 96 candidates per side. It does not guarantee a global optimum or model rarity.
5. **导出 JSON** includes unfiltered findings up to reporting limits. Reports may contain pack names, identifiers, paths and inventory details. Review and redact before sharing.

![Synthetic pack inspection](docs/overview.png)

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
