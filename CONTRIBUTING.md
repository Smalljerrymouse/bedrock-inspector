# 参与 Bedrock Inspector

欢迎玩家提交最小复现，也欢迎作者改进规则、翻译、文档和测试。中文和英文均可。

## 报告误报或漏检

写出工具版本、运行环境、对应的检查代码和操作步骤。将包名、路径、ID 和 UUID 换成虚构值，保留能触发问题的最少文件。附上实际输出、预期输出和判断依据。敏感信息请按 [安全说明](SECURITY.md) 处理。

## 修改代码

1. 从 main 新建分支。先在 tests 中加能复现问题的测试，并配一个相近的正常样例。
2. 修改 src 中的规则。输入都按不可信数据读取，不执行包内脚本。已有报告字段尽量向后兼容。
3. 新模块按依赖顺序加入 build.js。如影响网页脚本顺序，同步更新 tests/build.test.js。运行 `node build.js` 生成离线页。
4. 依次运行 [验证记录](TESTING.md) 开头的命令。易退化的检查补定向变异，要求指定命名测试触发断言。界面改动在宽屏和窄屏分别检查。
5. PR 中列出实际测试结果、已知限制和对旧报告的影响。仅提交有权按 [MIT](LICENSE) 分享的代码、文档和虚构数据。

## English

Reports and pull requests are welcome in English or Chinese. Provide a minimal, invented example, the tool and target game versions, reproduction steps, expected behavior and the observed finding code. Use a separate branch, add a failing test and a passing control, rebuild the offline page with `node build.js` and follow [TESTING.md](TESTING.md). Record which checks you ran and any limitations. Do not submit real packs, worlds, secrets, private reports or unlicensed assets.
