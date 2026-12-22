# 原版名称对照范围

0.6.1 只核对下列特定名称。对应来源是 Mojang [Bedrock Samples](https://github.com/Mojang/bedrock-samples/tree/8f675ac1018d3c170a8cc1027421275c7867ad2b) 的一份固定快照。仓库中未附带其贴图、模型或游戏文件。

| 类别 | 核对名称与依据 |
|---|---|
| 方块 | 无命名空间的 [flowing_water](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/blocks.json) |
| 地形图集 | [fire_0、still_water_grey 和十个 destroy_stage_0 至 destroy_stage_9 贴图路径](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/textures/terrain_texture.json) |
| 动画、几何模型 | [animation.actor.billboard](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/animations/actor.animation.json) 和 [geometry.item_sprite](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/models/entity/item_sprite.geo.json) |
| 渲染控制器 | controller.render 下的 [default](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/render_controllers/default.render_controllers.json)、[item_default](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/render_controllers/item_default.render_controllers.json)、[item_sprite](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/render_controllers/item_sprite.render_controllers.json)、[armor](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/render_controllers/armor.render_controllers.json) |
| 其他贴图路径 | [misc/enchanted_item_glint](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/textures/misc/enchanted_item_glint.png)、[models/armor/diamond_1](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/textures/models/armor/diamond_1.png)、[ui/store_play_button_mask](https://github.com/Mojang/bedrock-samples/blob/8f675ac1018d3c170a8cc1027421275c7867ad2b/resource_pack/textures/ui/store_play_button_mask.png) |

所选包中的文件和大小写问题优先检查。匹配表中的名称时，coverage.vanilla 记录类别、名称、引用数及首个示例。清单不涵盖所有版本、所有原版资源或运行时自动注册对象。未匹配的外部来源仍需核对。

## 其他规则的依据

- [微软的附着物说明](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/attachablereference/examples/attachabledefinitions/attachable)和[渲染控制器说明](https://learn.microsoft.com/en-us/minecraft/creator/documents/animations/animationrendercontroller)用于定位资源引用。
- [有序配方文档](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/examples/recipedefinitions/recipe_shaped?view=minecraft-bedrock-stable)说明空格代表空位。对不同长度的行不推定补齐方式。
- [社区实体指南](https://wiki.bedrock.dev/guide/custom-entity.html)和[配方说明](https://wiki.bedrock.dev/loot/recipes)提供刷怪蛋注册线索。只在命名相符、行为实体唯一且 is_spawnable 明确为 true 时提示可能的来源。
