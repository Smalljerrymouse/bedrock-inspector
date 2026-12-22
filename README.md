# Bedrock Inspector

**[在线体验](https://smalljerrymouse.github.io/bedrock-inspector/)** · [下载离线版](https://github.com/Smalljerrymouse/bedrock-inspector/releases/tag/v0.6.2) · [Try in English](https://smalljerrymouse.github.io/bedrock-inspector/#en) · [English guide](README.en.md)

检查 Minecraft 基岩版 Add-On 之间的依赖、配方和资源引用。可以在移除模组前预演影响，对比新旧版本，或把多个生产目标放在一起算材料。分析在浏览器本地完成，不上传模组，不改文件，不运行模组脚本。

### 选一个问题试试

| 想知道什么 | 试用步骤 |
|---|---|
| [停用小镇，茶园为什么也缺了碗？](https://smalljerrymouse.github.io/bedrock-inspector/#preview-zh) | 点「预演停用小镇」，在新增提示里找 `town:bowl`。点「全部恢复」撤回预演 |
| [三根竹子能做杯子还是碗？](https://smalljerrymouse.github.io/bedrock-inspector/#recipe-zh) | 点「筛选配方」，对比茶园和小镇各自的 `recipes/cup.json` |
| [做九个盒子和三张纸需要什么？](https://smalljerrymouse.github.io/bedrock-inspector/#plan-zh) | 点「核算成本」，再试「优先少做几批」 |

所有引导都用虚构数据。已有输入或报告时，点「新手引导」再选任务，会另开标签页。浏览器若拦截弹窗，可使用页面上的备用链接。

![离线版首页和三条示例任务](docs/overview.png)

**语言与隐私**　右上角切换中英文，浏览器只记住语言偏好。包名、路径、ID、JSON 报告与命令行保持原文。访问在线页会连接 GitHub Pages，点「保存离线版」可下载同一份网页。需要全程断网时，先下载再打开。详见[隐私说明](SECURITY.md)。

**反馈**　结果下方可选「有帮助」或「报告误报」，顶部「反馈」可提出建议或报告漏检。草稿只在本页生成。请先人工检查，再自行复制到评论或 [GitHub Issue](https://github.com/Smalljerrymouse/bedrock-inspector/issues/new)。不需要上传存档、模组或原始报告。

[0.6.2 版本说明](docs/release-0.6.2.md) · [贡献指南](CONTRIBUTING.md) · [MIT 许可](LICENSE) · [验证记录](TESTING.md)

独立社区工具，与 Mojang 或 Microsoft 无隶属关系。

## 玩家快速开始

1. 用新版 Edge 或 Chrome 打开在线版，或从版本页下载 `Bedrock-Inspector-0.6.2.html`。离线版也在源码的 [dist 目录](dist/Bedrock-Inspector.html)。
2. 点「试用示例」查看茶园、小镇与贴图包。已导入自己的文件时，示例会另开页面。向示例页添加文件会结束示例。
3. 将一起使用的 .mcpack、.mcaddon、.zip 拖进页面，或点「添加文件夹」选解压目录。可分次添加。换一批时先点「清空当前页」。
4. 如果手头有世界包清单，可点「添加世界清单」选 world_behavior_packs.json 或 world_resource_packs.json。两份都能选，无需上传整个世界。仅检查模组时可跳过。
5. 展开「检查范围与依赖」，确认需要的包都在，并留意未归包、读取异常和跳过的脚本。点击错误数或选择类别缩小范围。点「发现总数」清除所有筛选。
6. 对照文件位置逐项核对。比如两个包在同一工作台都用三根竹子，一个产杯子，另一个产碗，报告会列出两份配方。若是有意覆盖，请在独立测试世界确认结果。请先备份世界，避免在重要存档上直接移除模组。

「导出 JSON」保留未筛选的结果。每份检查和每个差异分类各列出最多 2000 条明细。常规检查超限时优先保留错误和警告。相同的行宽、组件组、资源引用或动画别名提示达到 4 条时，网页折叠展示，搜索会先按原始项筛选。导出前请留意包名、相对路径、标识符、UUID、翻译键、手动起点、核算时的库存、预算和自定义材料等信息。工具不上传文件、不改包、不启动游戏，也不执行模组脚本。分享报告前请自行检查和脱敏。

## 生产计划与材料成本

点「试用示例」，展开「生产计划与材料成本」，点「核算成本」。茶园的虚构配方里，目标是 9 个盒子和 3 张纸。每批用 3 张纸做 4 个盒子，做 3 批需要 9 张纸。先准备 12 张纸，交付后还剩 3 个盒子。

| 同一张生产单，不填库存 | 造纸 | 整单加工 | 结果 |
|---|---|---|---|
| 优先省材料 | 4 根甘蔗，4 批 | 7 批 | 少备 2 件，多做 1 批 |
| 优先少做几批 | 6 根竹子，3 批 | 6 批 | 做盒子剩下的 3 张纸正好交给第二个目标 |
| 指定盒子用 garden:box_extra、纸用 garden:paper | 10 根竹子，5 批 | 8 批 | 每批盒子改用 5 张纸，余 2 张纸和 3 个盒子 |

1. 「添加目标」可放入 1 到 16 个不同的物品，也可在「配方可达性」里点「核算材料」加入。同一物品合并填写，数量为 1 到 1,000,000 的整数。已有目标再次从卡片加入时保留数量。逐张配方的卡片会选定对应做法。
2. 填入共用库存，例如 `garden:paper=2,minecraft:bamboo=1`。最多 256 项，每项只填一次。库存只抵扣原料，已有成品和归还的旧工具不能抵扣新做数量。输出会分开列出还要备的材料、动用库存和完成后余料。「共用产出」是由之前工序的余料或副产物满足的数量。
3. 单目标沿用默认路线，多目标默认优先省材料。也可选「优先少做几批」或按填写顺序使用默认路线。手选配方会锁定该物品的制作方式，其他做法的副产物不能顶替指定产出。预算比较整单外部备料件数，超出时提示，不会强行更改目标或中止计划。
4. 展开「查看备选路线」核对其他可核算方案的用料、库存、配方和加工顺序。改变表单会清除旧结果，重新核算后再导出。停用、恢复包和调整起点会保留表单，已核算的计划会自动重算。更换输入或切换检查模式会清空表单。

[查看茶园生产计划截图](docs/plan.png)

### 怎样选择路线

- 比较目标和中间材料的不同配方、已声明的标签成员，以及部分目标顺序。对直接使用基础材料的多种目标，会额外尝试把各自用量或批次较少的做法组合起来。每个候选都从同一份库存重新逐批核算。会尝试自行合成有配方的常用原版材料。手动指定的材料起点仍按外部备料计数。
- 先考虑有完整材料路径的方案，再考虑依赖条件的方案。省材料按外部备料总件数、再按加工批数比较，少做几批则顺序相反。同分保留先找到的方案。件数没有折算稀有度、耗时或货币价值。没有可核算方案时总量留空。
- 多目标会合并能安全提前的相同工序。如果中间工序会提供所需材料，就保留原顺序。涉及标签替换、返还或条件来源的工序也保留原顺序。
- **每侧最多核算 96 个候选**，另有工作量和整数上限。只尝试部分排列和替代组合，不混搭多张配方分摊同一物品的批量，也不拆分标签成员拼成一批。最多展示 3 条不同的备选，每条的材料、库存、工序与工序明细各列前 12 项。即使未触发上限，也不保证全局最优。

- 参考微软的[有序配方](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shaped?view=minecraft-bedrock-stable)和[无序配方](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shapeless?view=minecraft-bedrock-stable)格式。有序按实际格数，无序累计重复材料和 count，多产出分别入账。非标准的单格多件输入标记待核对。同 ID 输入和产出只复用明确返还的部分，工序列出连续做完这些批次需要先备和最终留下的量。食用返还、工具耐久、燃料和脚本不自动计入。
- [固定价格交易](https://learn.microsoft.com/en-us/minecraft/creator/documents/createtradetable?view=minecraft-bedrock-stable)按声明数量估算并保留条件提示。浮动价格、随机掉落、找不到来源或有循环缺口时列出缺少的物品，完整总量留空。对照模式下两侧使用相同需求，只有都能算齐才比较数量。修改输入会清掉之前的计划，需要重新计算再导出。

### 作者复核

同一产出有多个做法时，检查器把批次换算到相同产量。只在单一产出、直接原料种类相同、各原料用量均不低且至少一种更高时提示。不会给原料定价，也不判断玩法是否平衡。

疑似净增检查涵盖单张配方完整返还所有输入并多出物品，以及最多 6 步的单进单出简单合成环。每条线索给出起始数量、整数批次、净增和文件。例子中 9 枚压成 1 捆，再拆出 10 枚，静态净增 1 枚。新版拆回 9 枚，提示消失。检查独立于可达性，仍要核实第一份材料从哪来。

上述复核仅分析数量明确、无歧义的部分有序和无序配方，跳过熔炉、锻造、标签、变体、额外元数据和交易等情形。每类最多 200 组，最多检查 30,000 对用量和 60,000 次转换边。线索不能证明游戏内一定可以反复获利。优先级、解锁和工作台请在测试副本核实。作者复核与常规告警分开统计。

## 配方可达性

**一分钟试用。** 点「试用示例」，展开「配方可达性」，筛选「循环待解」。茶园里种子能换叶片，叶片又能换种子。现在填写 `garden:seed`，点「重新分析」。两条配方都可以从已有的种子开始，茶也有了材料路径。点「恢复默认」可以重试。「升级差异」的示例在新版加入了从小麦种子获得茶种的途径。

| 状态 | 怎么理解 | 下一步 |
|---|---|---|
| 有材料路径 | 在当前假设下可以追到起点 | 展开核对材料种类和来源文件 |
| 依赖条件 | 路径需要关联的掉落或交易 | 核对触发方、生成条件、概率、交易等级与价格 |
| 循环待解 | 一组物品仍在互相依赖，尚未找到打破循环的已知入口 | 查看第一份材料是否由任务、脚本或另一模组提供 |
| 起点待查 | 包中没有已知入口、上游材料还没解决，或存在缺失与歧义 | 补齐行为包，查看标签、文件路径与未关联的来源线索 |

默认按不同产出 ID 统计。有多张配方时，任一可用路径就能让物品获得来源。「逐张配方」可以检查每种做法，避免已有物品或另一条配方掩盖问题。展开后从目标往回读，箭头右边是所需材料。常规检查的发现总数和退出码不包含这些路径判断。

常用原版起点是可关闭的工具假设，页面会显示本次用到的 ID。不会把所有 minecraft 命名空间的物品视为可得。可以添加来自其他玩法的起点，最多 256 个，使用带命名空间的完整 ID。手动起点不会消除缺少定义等常规报告。在预演中重新分析会保留停用选择，升级对照会对两侧使用相同假设。切换模式、清空、重新选择输入或重新发起一次扫描会重置假设，导出报告会保留本次已应用的起点。

### 能追到哪一步

- 分析行为包 recipes 目录内的[有序](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shaped?view=minecraft-bedrock-stable)、[无序](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shapeless?view=minecraft-bedrock-stable)、[熔炉](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_furnace?view=minecraft-bedrock-stable)与[锻造转化](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_smithing_transform?view=minecraft-bedrock-stable)。只看布局实际用到的符号，支持多产出。解锁条件不充当原料。锻造转化的数量计算要求模板、基础物品、附加材料和结果齐全。
- 同一做法中所有材料种类都要有来源。对声明格式版本至少为 1.20.50 的物品，读取 [minecraft:tags](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/itemreference/examples/itemcomponents/minecraft_tags) 中明确列出的成员。任一已知成员可满足标签。没有内置完整原版标签库。旧版数据值按具体标记保留，未模拟通配匹配。
- 从实体、组件组、方块或其排列的组件引用追踪[掉落表](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/loottablereference/examples/loottablecomponents/loot_table?view=minecraft-bedrock-stable)和[交易表](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/tradetablereference/examples/tradetablecomponents/trade?view=minecraft-bedrock-stable)。支持嵌套掉落、普通或分组交易。交易要求先有全部 wants 材料，只有 gives 能成为产出。未追到触发方的表只作线索。备选交易、脚本发放、自然生成和任务奖励等可能需要手动补充。
- 同包头 UUID 多候选、配方 ID 重复、同路径来源表冲突等情形保守处理。缺少输入、未支持的格式或分析超限会影响结果。每侧图索引最多 12,000 条规则、60,000 个输入与产出项，单列最多 2,000 条未关联来源线索和 100 个跳过原因。页面与命令行限制展开步数，大图请结合 JSON 查看。
- **可达性只回答材料种类的依赖关系。** 数量和返还另见材料成本。工作台、解锁、概率、实际加载顺序和配方优先级仍需核实。没有找到路径不能证明生存模式一定拿不到物品。

## 预演卸载

1. 在「模组检查与卸载预演」一起加入正在使用的包。展开「卸载预演」，核对包名、版本和来源，点「停用」。继续停用其他包，或点「恢复」「全部恢复」。添加新输入或切换页面会重置预演。
2. 先看「新增发现」。试用示例中停用「小镇」，茶园的汤仍需返还 town:bowl。报告会指出引用它的文件，世界清单也会提示缺包。保留的世界清单代表原先的要求。
3. 「未再识别」列出失去全部已知来源的定义或贴图。「仍有来源」列出还有其他包提供的项，展开可看剩余引用。来源仍在不保证内容或游戏效果相同。
4. 单独查看随整包移出的发现。其余不再出现的发现可能来自冲突消失、位置或条件变化，不代表都已修复。下方的筛选器只作用于预演后的检查结果。

**即使新增发现为零，也请先备份世界，在副本中试用。** 预演只在内存里重算，不会卸载包、修改世界清单或读取存档数据库。旧背包、箱子、实体、已放置的方块和脚本仍可能依赖这些内容。

## 比较升级

点「升级差异」，左侧添加旧版，右侧添加新版。建议在两侧都放入仍会使用的其他包和相应的世界清单。点「开始对比」。两侧独立检查，可交换、分别清空或多次添加。试用示例中，小镇更换了碗的 ID，茶园仍引用旧碗，汤的定义也在版本号未变时发生了调整。

- 依据包头 UUID 和行为包、资源包类型配对，文件名或顺序可以变化。同名换 UUID 会列为仅旧版和仅新版。多候选、清单含重复键、UUID 无效或包类型冲突时不自动配对。纯数字三段版本按数值判断升降，带后缀的不同版本只提示标记不同。
- 查看配对包的依赖增减、文件变化和版本号未变的编辑。依赖版本替换会同时列出移出和新增。对照所有包的定义，区分新增、未再识别和仍有来源。相同 ID 的内容比较限于已配对包内两侧都只有一个明确来源的已解析定义。整包增减单列。工具不会猜测 ID 改名、自动迁移数据或模拟加载优先级。
- 文件按包内相对路径比较。JSON 与可解析材质忽略对象键顺序、注释及空白，数组保留顺序。语言文件比对解码后的文本。贴图在预算内比较摘要。脚本与其他未解析的二进制文件只比较路径和长度，同长时列为未核实。解析失败、输入不全时，请先补全文件再解释差异。
- 「新增发现」按级别、规则、标题和相关位置对照，不等于新增故障数量。移动文件或调整字段可能让原有发现被重新列出。报告截断时，两侧对照只能覆盖已列出的发现。

## 结果分级

| 级别 | 示例 | 建议 |
|---|---|---|
| 错误 | 无法读取文件、重复 JSON 键、包或模块 UUID 重复、零字节贴图 | 优先核查。部分文件可能没有参与后续分析。 |
| 需核对 | 声明版本与已选包不同、找不到自定义物品、配方输入重复而产出不同、同路径图片字节不同 | 补齐关联包，结合作者说明核实是否有意覆盖。 |
| 提示 | 定义或图片相同、可能引用外部图集、不同语言的键或参数有差异 | 核对需要的条目。提示不等于游戏内故障。 |

## 资源和配方检查

- 支持资源包内的附着物外观定义（attachables）。检查其模型、贴图、动画引用和动画别名。客户端实体和附着物引用的渲染控制器会与资源包 render_controllers 目录中的定义对照。条件只读取控制器名称，不执行 Molang。贴图路径重复缺失时合并显示引用位置。
- 「检查范围与依赖」单列与[原版样例名称](docs/vanilla.md)相符的引用。只有没找到包内提供者时才查询有限清单。SPAWN_EGG 提示同名可生成实体可能注册了刷怪蛋。请在目标游戏版本内核对。
- RECIPE_LAYOUT 表示有序配方的行宽不一致。本工具不确定空格位置，跳过该配方的冲突检测、可达性和数量计算。缺材料符号等其他格式错误仍报 RECIPE_FORMAT。


| 看到的结果 | 可以怎样核对 |
|---|---|
| SCRIPT_ENTRY、SCRIPT_CASE、SCRIPT_EMPTY | 按[脚本入口示例](https://learn.microsoft.com/en-us/minecraft/creator/documents/scriptingservers?view=minecraft-bedrock-stable)核对当前包的 modules[].entry。仅比对包内 js、mjs、ts 文件路径和长度，其他包或嵌套子包不能提供入口。存在同名文件不保证可以加载或运行。 |
| DUP · 掉落表 | 按相对路径比较 JSON。键顺序、注释与空白不影响结果，数组顺序保留。内容不同需核对，同内容为提示。无法读取、重复键或无法解析时不确认相同。 |
| DUP · 材质 | 读取资源包 materials 目录的 .material 文本，按[材质定义与继承](https://learn.microsoft.com/en-us/minecraft/creator/documents/material-files?view=minecraft-bedrock-stable)将 child:parent 拆开。同一个子材质会对照父材质和定义。只比较静态声明，不模拟游戏合并或着色器效果。 |
| ANIMATION_ALIAS、EXTERNAL | 核对[客户端动画和控制器](https://learn.microsoft.com/en-us/minecraft/creator/documents/animations/animationsoverview?view=minecraft-bedrock-stable)的本地别名、条件条目的键和常见完整 ID。仅从资源包对应目录找定义。未选原版或其他包时可出现外部来源提示。控制器重名时不猜测采用哪份状态表，最多核对 10 万个状态别名，超限会提示。不求值 Molang。 |
| WORLD_VERSION、WORLD_TYPE、WORLD_MISSING、WORLD_DUP、WORLD_FORMAT | 参考[世界包引用检查](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/mctoolsvalreference/wpackrefs?view=minecraft-bedrock-stable)。按 pack_id、包头 UUID、模块类型与三段版本数组比对。只核对清单明确引用的包，重名 UUID 不自动选版本。多份清单分别比较所选包的全集。 |

清单支持单独选取、拖入，或放在普通模组目录之外随目录导入。先添加清单而尚未提供包时会提示继续添加，避免将所有条目判为缺失。未提供世界清单时不推测哪些包已启用。检查不会打开存档数据库，也不能证明存档内物品可以安全移除。导出报告中的 worldLists 包含清单相对路径、包 ID 和版本，请注意脱敏。

## 检查范围和限制

- **文件**。按最近的 manifest.json 分包。坏清单会隔开子目录，包外散落文件列入未归包。支持 UTF-8 JSON、JSONC、文件头 BOM、注释、尾逗号。宽松解析单列文件名。重复键位置从第 1 行第 1 列开始，按同一对象比较，通常按最后一个值分析。含重复键的世界清单不参与匹配。宽松解析成功不能证明游戏接受该格式。
- **包与依赖**。按 [清单文档](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/addonsreference/packmanifest?view=minecraft-bedrock-stable) 区分包头、模块与脚本依赖。包 UUID 忽略大小写。依赖版本按三段数组或版本字符串转换后比较，上下版本不一致均提示核对。多个目标包共用 UUID 时不猜测生效版本。脚本 module_name 单列，未验证游戏是否提供该模块。缺少 format_version 的简略清单按兼容模式读入，不执行全部格式检查。
- **配方**。分别比较[有序合成](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shaped?view=minecraft-bedrock-stable)、[无序合成](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shapeless?view=minecraft-bedrock-stable)和[熔炉加工](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_furnace?view=minecraft-bedrock-stable)。仅比较存在相同工作台标签的同类型配方，双方均未声明工作台时放进单独一组。无序合并数量，有序解析符号与相对摆法、保留内部空格。仅对 1.20.80 起显式设置 assume_symmetry 为 true 的有序配方增加镜像比较。材料标签仅按相同名称匹配。1.20.0 起的有序与无序配方忽略旧 data 字段。对象属性次序不影响比较，多产出列表保留顺序。未处理跨类型竞争、标签实际覆盖的物品集合、通配符与所有旧版别名。报告列出显式优先级，不推断实际赢家。
- **资源与引用**。检查部分物品、方块、实体、模型、图集、掉落表、交易、返还容器与组件组引用，跟踪物品和方块材质到图集与贴图的路径。每处图集引用至多显示 32 个上游位置。只比较同相对路径的图片文件，普通检查先看长度，同长度有预算时计算 SHA-256。升级模式也会在各侧为单份贴图计算摘要。无法确认时注明未比较。不会解码像素或验证图片是否可正常显示。界面布局按同路径比较，不模拟 UI 合并。
- **语言**。同一包内比对 texts/*.lang 的键集合、重复键及常见[翻译占位符](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/rawmessagejson)。支持 %s、%%1 及 %1$s 等写法，按参数编号集合比较，跳过无法判断的混用格式。不会比较译文质量。原版资源、语言回退及外部包可能提供缺项。
- **限制**。普通 UTF-8 ZIP（存储或 Deflate）或目录。最多三层压缩包。所有输入合计最多 50,000 个条目，其中包内展开条目最多 30,000 个。单包上限 96 MiB，animations 目录内单个动画 JSON 或 JSONC 最多 16 MiB，其他单个文本文件最多 4 MiB，JSON 嵌套最多 128 层。读取预算 192 MiB，其中图片摘要最多 48 MiB、单图最多 16 MiB。统计含超出展示上限的发现。加密、分卷及 ZIP64 不支持。只在内存中读取所需内容。脚本、未知格式与动态生成的定义不参与语义分析。报告无法判定文件安全性、实际包优先级或游戏内兼容性。

## 开发者

使用 Node.js 22+，运行检查器无需第三方依赖。仓库根目录运行以下命令。测试样例全部虚构。

~~~sh
node build.js
node --test tests/*.test.js
node tests/mutations.js
python -B tests/integration.py
node cli.js tests/generated/tea.mcaddon
node cli.js --plan shop:box --count 9 tests/generated/workshop.mcpack
node cli.js --plan shop:box --count 9 --plan shop:paper --count 3 --optimize materials tests/generated/workshop.mcpack
node cli.js --plan shop:box --count 9 --recipe shop:extra --plan shop:paper --count 3 --optimize batches tests/generated/workshop.mcpack
node cli.js --plan shop:box --count 9 --stock "shop:paper=2,minecraft:bamboo=1" --budget 2 tests/generated/workshop.mcpack
node cli.js --plan shop:box --count 9 --recipe shop:extra tests/generated/workshop.mcpack
node cli.js --json --plan shop:box --count 9 --compare tests/generated/workshop.mcpack --to tests/generated/workshop2.mcpack
node cli.js tests/generated/garden.mcpack
node cli.js --no-common --start garden:seed,minecraft:stick tests/generated/garden.mcpack
node cli.js --preview 2 tests/generated/garden.mcpack tests/generated/start.mcpack
node cli.js --json --compare tests/generated/garden.mcpack tests/generated/start.mcpack --to tests/generated/garden.mcpack
node cli.js tests/generated/prior.mcaddon
node cli.js --preview 2 tests/generated/prior.mcaddon
node cli.js --json --preview 1,2 tests/generated/prior.mcaddon
node cli.js --json --compare tests/generated/prior.mcaddon --to tests/generated/next.mcaddon
node cli.js --json tests/generated/checkup.mcaddon tests/generated/world_behavior_packs.json tests/generated/world_resource_packs.json
node cli.js --json tests/generated/review.mcaddon
~~~

最后两个样例故意保留问题，退出码应为 1。命令行同时接收目录、压缩包和指定名称的世界包清单。普通检查先打印包序号。--preview 使用从 1 开始的原始包序号，输入文件与顺序须保持一致。--compare 与 --to 之间是旧版输入，之后是新版输入，双方分别适用上述预算。退出码 0 表示没有错误级发现，1 表示任意一侧有错误级发现，2 表示调用失败或检查中断。警告、未核实的文件或缺失 ID 不一定使退出码变为 1。普通检查保留原报告字段，预演和对比 JSON 包含 before、after、changes、incomplete 与 disabled 或 pairs。自动化使用时需检查不完整标志、差异及截断提示。成功解析的材质和世界清单也计入 JSON 统计。检查类别为 files、packs、recipes、assets。详见[验证记录](TESTING.md)和[开发指南](CONTRIBUTING.md)。

配方参数可与所有模式合用。--no-common 关闭内置起点，--start 后跟逗号分隔的物品 ID，也可以重复使用。文本报告最多展开 100 个产出。JSON 的 reachability 包含 items、rules、loops、hints、assumed、starts、counts 及跳过与截断信息。items 中 target 为真的条目参与计数，via 和 loop 是从 0 开始的索引。changes.routes 只列出前后状态不同的产出，none 表示该侧未列为配方产出。相同状态下换了来源，可查阅两侧的 rules 和文件差异。

重复 `--plan` 增加目标，每个目标后可分别跟 `--count` 和 `--recipe`。整单共用 `--stock`、`--budget` 和 `--optimize`。策略可选 materials、batches、default。演示包和测试包的命名空间及配方不同，shop 样例只用竹子造纸。

普通报告的 production 包含 gains、costs、examined、truncated。指定 --plan 或在页面完成核算后，导出的顶层 plan 包含 request、current 和可用时的 before、delta。current.status 为 ready、conditional、blocked、unavailable 或 limit。rawUnits 为空时不应推断为零成本。超出安全整数、5,000 条工序或内部工作量上限会停止核算。材料缺口和复核提示不改变退出码。自动化场景请同时检查状态、输入是否完整及超限标志。

单目标保留 request.target、count、recipe，多目标使用 request.targets。成功时 current.targets 按核算顺序记录 target、count、recipe 和共享量 shared。完全由共享产出满足的目标可没有独立配方。启用优化时 optimization 包含 mode、examined、truncated、baseline、alternatives。备选中的 partial 表示摘要不完整。升级和卸载两侧分别优化，同一需求可能采用不同路线。缺少目标或锁定配方时请检查 target 和 reason。

## 参与

欢迎提交最小复现、规则改进与翻译。请用虚构包复现并附上期望和实际结果。不要提交地图、服务器凭据或未经授权的第三方素材。规则变更请同时添加问题样例和正常对照。易退化的行为还应附带能让指定断言失败的变异。

代码以 [MIT](LICENSE) 许可提供。仓库仅提供检查工具、虚构测试样例和演示截图。

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
