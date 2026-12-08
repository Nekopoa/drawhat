// ---------- Roll 灵感骰子：自有词库数据（与逻辑分离） ----------
// 【来源与加工说明，可公开】词条为本项目人工编写的中文视觉词，非整包搬运任何外部数据。
// 分类骨架参考公开的标签槽位分类思想（如按画面可见元素分槽）与通用视觉维度清单；
// 中文词面人工精选改写。受限数据源（语义网络/同义词典/词向量/社区翻译与共现原文件）
// 仅作方法参考，一律不进仓、不随产品分发；IP 类（角色/作品/作者）整类不收；
// NSFW 词在建边之前已过滤。每词四段：词面|语义簇短码|频度(3=高频 2=中频 1=长尾)，词间以空白分隔。
const ROLL_SLOT_DEFS=[
['scene_out','室外场景','s',`
海边|water|3 沙滩|water|3 海岸|water|3 礁石|water|2 海湾|water|2 码头|water|2 港口|water|2 湖畔|water|3 湖面|water|2 河边|water|3 溪流|water|2 瀑布|water|2 池塘|water|2 水洼|water|1 渡口|water|1 灯塔|water|2 帆船|water|2 渔港|water|1 芦苇荡|water|1 入海口|water|1 冰川|water|2 温泉|water|2 荷塘|water|2
山林|nature|3 森林|nature|3 树林|nature|3 竹林|nature|2 樱花林|nature|2 白桦林|nature|2 松林|nature|2 山谷|nature|3 峡谷|nature|2 山脊|nature|2 山顶|nature|2 悬崖|nature|2 高原|nature|2 雪峰|nature|2 苔原|nature|1 灌木丛|nature|1 林间空地|nature|1 树荫|nature|2 草地|nature|3 草原|nature|3 花田|nature|2 麦田|country|2 油菜花田|country|1 梯田|country|1
天台|urban|3 街道|urban|3 巷子|urban|3 十字路口|urban|2 广场|urban|3 公园|urban|3 车站|urban|3 地铁站|urban|2 天桥|urban|2 步行街|urban|2 老街|urban|2 霓虹街|urban|2 涂鸦墙|urban|1 钟楼|urban|1 教堂|urban|2 图书馆|urban|2 咖啡馆|urban|3 便利店|urban|2 书店|urban|2 公寓楼|urban|1 工厂|urban|1 仓库|urban|1 高架桥|urban|1
庭院|country|2 村落|country|2 农舍|country|2 石桥|country|1 田埂|country|1 打谷场|country|1 篱笆|country|1 晒谷场|country|1
废墟|ruins|2 废弃车站|ruins|1 古城墙|ruins|1 断壁|ruins|1 老宅院|ruins|1 荒废教堂|ruins|1
幻想森林|fantasy|1 悬浮岛|fantasy|1 水晶洞穴|fantasy|1 云端城|fantasy|1 魔法阵|fantasy|1
`],
['scene_in','室内场景','s',`
卧室|home|3 客厅|home|3 厨房|home|3 书房|home|3 浴室|home|2 阳台|home|2 阁楼|home|1 玄关|home|1 楼梯间|home|1 地下室|home|1 电梯间|home|1 走廊|home|2 储物间|home|1 窗边|home|3 老木桌|home|2 壁炉|home|2 地毯|home|1 书架|home|3 沙发|home|2 吊灯|home|2 露天阳台|home|1 老式厨房|home|1 育婴室|home|1 衣帽间|home|1
咖啡馆|cafe|3 餐厅|cafe|2 茶室|cafe|2 面包房|cafe|2 甜品店|cafe|2 居酒屋|cafe|1 小酒馆|cafe|1 食堂|cafe|1 唱片店|cafe|1 花店|cafe|2
教室|study|3 图书馆|study|3 自习室|study|2 画室|study|2 实验室|study|2 礼堂|study|1 报告厅|study|1 琴房|study|1 舞蹈室|study|1
工厂车间|industry|1 工作室|industry|2 仓库|industry|2 修理铺|industry|1 铁匠铺|industry|1 旧车库|industry|1
神社|sacred|2 教堂内|sacred|2 寺庙|sacred|2 修道院|sacred|1
温室|leisure|2 花房|leisure|1 剧场|leisure|2 电影院|leisure|1 展览馆|leisure|2 健身房|leisure|1 游泳馆|leisure|1 候车厅|leisure|1 车厢|leisure|1 帐篷|leisure|2 营业厅|leisure|1 银行大厅|leisure|1 地铁车厢|leisure|1 候机厅|leisure|1 温室大棚|leisure|1 旋转木马|leisure|1 游乐场|leisure|1
`],
['time','时刻时段','s',`
黎明|dawn|3 清晨|dawn|3 日出|dawn|3 破晓|dawn|2 拂晓|dawn|2 晨间|dawn|1 破晓前|dawn|1
正午|day|3 上午|day|2 午后|day|3 晌午|day|1 白昼|day|2 日光下|day|1
黄昏|dusk|3 傍晚|dusk|3 日落|dusk|3 暮色|dusk|2 薄暮|dusk|1 余晖|dusk|1 暮色四合|dusk|1 傍晚时分|dusk|1
深夜|night|3 夜晚|night|3 午夜|night|2 入夜|night|2 夜半|night|1 凌晨|night|2 子夜|night|1 月夜|night|2
`],
['weather','天气天象','s',`
晴空|clear|3 晴朗|clear|3 万里无云|clear|2 薄云|clear|2 微风|clear|2 蓝天|clear|3
雨天|rain|3 骤雨|rain|2 细雨|rain|3 毛毛雨|rain|2 雨后|rain|3 雷阵雨|rain|2 夜雨|rain|1 阴雨|rain|2
初雪|snow|3 落雪|snow|2 大雪|snow|2 雪后|snow|3 暴雪|snow|1 飘雪|snow|2 残雪|snow|1
薄雾|fog|2 浓雾|fog|2 晨雾|fog|2 云雾|fog|2 霾|fog|1 雾霭|fog|1
雷电|storm|2 台风|storm|1 暴风雨|storm|2 冰雹|storm|1 狂风|storm|2 沙尘|storm|1
彩虹|special|2 流星|special|2 极光|special|2 日食|special|1 月食|special|1 星轨|special|1 银河|special|2 萤火虫|special|2
`],
['season','季节节庆','s',`
春天|spring|3 初春|spring|3 早春|spring|2 樱花季|spring|3 春分|spring|1 惊蛰|spring|1 踏青|spring|1 赏樱|spring|1
夏天|summer|3 盛夏|summer|3 初夏|summer|2 夏日|summer|3 三伏天|summer|1 夏至|summer|1
秋天|autumn|3 深秋|autumn|3 初秋|autumn|2 红叶季|autumn|2 秋分|autumn|1 霜降|autumn|1
冬天|winter|3 寒冬|winter|3 初冬|winter|2 隆冬|winter|2 冬至|winter|1 雪季|winter|1
夏日祭|festival|2 庙会|festival|2 灯会|festival|2 花灯节|festival|1 圣诞|festival|2 新年|festival|3 春节|festival|3 元宵|festival|2 中秋|festival|2 端午|festival|1 七夕|festival|1 万圣夜|festival|1 狂欢节|festival|1 丰收节|festival|1
`],
['person','人物类型','s',`
少女|youth|3 少年|youth|3 女孩|youth|3 男孩|youth|3 女高中生|youth|2 男高中生|youth|2 大学生|youth|2 孩童|youth|2 双胞胎|youth|1 转学生|youth|1 女学生|youth|2 男学生|youth|2
女人|adult|3 男人|adult|3 青年|adult|3 女子|adult|2 男子|adult|2 上班族|adult|3 夫妻|adult|2 孕妇|adult|1 中年人|adult|2
老人|elder|3 老奶奶|elder|2 老爷爷|elder|2 老者|elder|2 婆婆|elder|1
店主|profession|2 旅人|profession|3 机械师|profession|2 厨师|profession|2 医生|profession|2 老师|profession|2 咖啡师|profession|2 花店老板|profession|1 邮差|profession|1 木匠|profession|1 铁匠|profession|1 渔夫|profession|1 农夫|profession|1 画家|profession|2 音乐家|profession|2 舞者|profession|2 摄影师|profession|2 图书管理员|profession|1 钟表匠|profession|1 陶艺师|profession|1 酿酒师|profession|1 裁缝|profession|1 司机|profession|1 飞行员|profession|1 护士|profession|2 律师|profession|1 记者|profession|1 面包师|profession|2 调酒师|profession|1 花匠|profession|1 银行职员|profession|1 宇航员|profession|1 导游|profession|1 雕刻师|profession|1 磨坊主|profession|1
巫女|fantasy|2 魔法师|fantasy|2 剑士|fantasy|2 骑士|fantasy|2 精灵|fantasy|2 妖精|fantasy|1 龙女|fantasy|1 女武神|fantasy|1 炼金术师|fantasy|1 召唤师|fantasy|1 星象师|fantasy|1 傀儡师|fantasy|1 吟游诗人|fantasy|1 忍者|fantasy|2 猎人|fantasy|1 修女|fantasy|1 公主|fantasy|2 王子|fantasy|2 女王|fantasy|1 国王|fantasy|1 侍从|fantasy|1 守卫|fantasy|1 刺客|fantasy|1 弓手|fantasy|1 牧师|fantasy|1
邻家女孩|everyday|2 背包客|everyday|2 街头艺人|everyday|2 情侣|everyday|2 一家人|everyday|2 旅伴|everyday|1 同桌|everyday|1 球迷|everyday|1 游客|everyday|2 邻居|everyday|1 快递员|everyday|1 摊主|everyday|1 老友|everyday|1 陌生人|everyday|1
`],
['creature','非人','s',`
猫|animal|3 狗|animal|3 狐狸|animal|3 鹿|animal|2 兔子|animal|3 熊|animal|2 狼|animal|2 松鼠|animal|2 刺猬|animal|1 水獭|animal|1 小鹿|animal|2 山羊|animal|1 野猪|animal|1 马|animal|2 驴|animal|1 猫崽|animal|1
猫头鹰|bird|3 乌鸦|bird|2 白鸽|bird|2 麻雀|bird|2 燕子|bird|2 孔雀|bird|2 鹦鹉|bird|2 海鸥|bird|2 鹰|bird|2 雏鸟|bird|1 白鹭|bird|1 鹤|bird|1
鲸|aquatic|2 海豚|aquatic|2 金鱼|aquatic|2 章鱼|aquatic|1 水母|aquatic|2 海龟|aquatic|1 鲨鱼|aquatic|1 鲤鱼|aquatic|1 珊瑚|aquatic|2 海马|aquatic|1 贝壳|aquatic|2
蝴蝶|insect|3 蜜蜂|insect|2 蜻蜓|insect|2 萤火虫|insect|2 瓢虫|insect|1 蜘蛛|insect|1 蚂蚁|insect|1 甲虫|insect|1 蚕|insect|1
机器人|mech|3 机械臂|mech|2 无人机|mech|2 人偶|mech|2 蒸汽机关|mech|1 发条玩具|mech|1 机械兽|mech|1
史莱姆|myth|2 龙|myth|2 独角兽|myth|2 凤凰|myth|2 狮鹫|myth|1 妖怪|myth|2 石像鬼|myth|1 精灵生物|myth|1 麒麟|myth|1 水精灵|myth|1
`],
['event','活动事件','s',`
看日出|leisure|3 赶集|leisure|2 野餐|leisure|3 放风筝|leisure|2 登山|leisure|3 露营|leisure|3 钓鱼|leisure|2 划船|leisure|2 骑行|leisure|2 徒步|leisure|2 冲浪|leisure|2 赏花|leisure|3 晒太阳|leisure|2 堆雪人|leisure|2 观星|leisure|2 采蘑菇|leisure|1 拾贝壳|leisure|1 放河灯|leisure|1 荡秋千|leisure|1 踏青|leisure|2 夜游|leisure|1 泛舟|leisure|1 打雪仗|leisure|1 野炊|leisure|1 赏月|leisure|2 喂猫|leisure|1 浇花|leisure|1
修钟表|craft|2 画画|craft|3 弹琴|craft|2 读书|craft|3 写字|craft|2 缝纫|craft|1 插花|craft|2 泡茶|craft|2 烤面包|craft|1 雕刻|craft|1 调色|craft|2 拉坯|craft|1 编织|craft|1 磨墨|craft|1 裱画|craft|1 拍照|craft|2 冲印|craft|1 调香|craft|1 制陶|craft|1 织毛衣|craft|1
跳舞|social|3 聚会|social|2 告别|social|2 拥抱|social|3 握手|social|2 并肩走|social|1 对视|social|2 交谈|social|2 唱歌|social|3 演奏|social|2 碰杯|social|1 牵手|social|2 重逢|social|1 和解|social|1 争吵|social|1 合影|social|2 送礼|social|1
奔跑|rush|3 追逐|rush|2 跳跃|rush|2 转身|rush|2 回望|rush|3 赶路|rush|2 冲刺|rush|1 踉跄|rush|1 旋转|rush|2 起飞|rush|1 坠落|rush|1 飘落|rush|2
发呆|quiet|2 打盹|quiet|2 沉思|quiet|2 看雨|quiet|2 小憩|quiet|1 托腮|quiet|1 靠着窗|quiet|2 闭目|quiet|2 侧卧|quiet|1 抱膝坐|quiet|2
`],
['camera','镜头构图','s',`
近景|dist|3 远景|dist|3 中景|dist|2 特写|dist|3 全景|dist|2 大特写|dist|1 半身像|dist|2 全身像|dist|2
俯拍|angle|3 低机位|angle|3 仰拍|angle|2 平视|angle|3 鸟瞰|angle|2 过肩|angle|1 侧拍|angle|2 贴地机位|angle|1 斜角|angle|1
居中构图|frame|3 三分法|frame|2 对称构图|frame|2 框架构图|frame|2 前景遮挡|frame|1 引导线|frame|1 留白|frame|2 镜像构图|frame|1
浅景深|focus|3 背景虚化|focus|3 焦点清晰|focus|2 失焦|focus|1 柔焦|focus|1
`],
['style','风格媒介','s',`
插画|paint|3 水彩|paint|3 油画|paint|2 手绘|paint|3 素描|paint|2 版画|paint|1 厚涂|paint|2 浮世绘|paint|1
摄影|photo|3 写实|photo|3 胶片|photo|2 黑白摄影|photo|2 宝丽来|photo|1 长曝光|photo|1
3D渲染|three|3 三维动画|three|2 低多边形|three|2 黏土质感|three|1 手办质感|three|1
电影感|film|3 动画|film|3 定格动画|film|1 赛璐璐|film|1 纪录片质感|film|1
剪纸|craft|1 布艺|craft|1 纸雕|craft|1 陶艺|craft|2
`],
['top','服装上身','d',`
衬衫|shirt|3 T恤|shirt|3 衬衣|shirt|2 亚麻衬衫|shirt|2 条纹衫|shirt|2 高领衫|shirt|2 泡泡袖衬衫|shirt|1 荷叶边上衣|shirt|1 罩衫|shirt|1 polo衫|shirt|1 束腰衬衫|shirt|1 灯笼袖上衣|shirt|1 方领上衣|shirt|1 帽衫|shirt|2 运动服|shirt|2 家居服|shirt|1 睡衣|shirt|2 工装背心|shirt|1
毛衣|knit|3 针织衫|knit|3 开衫|knit|2 高领毛衣|knit|2 粗棒针织|knit|1 麻花毛衣|knit|1 镂空针织|knit|1 短款毛衣|knit|1 绞花开衫|knit|1 羊毛衫|knit|2
外套|coat|3 风衣|coat|3 大衣|coat|3 夹克|coat|2 西装外套|coat|2 羽绒服|coat|2 皮衣|coat|2 斗篷|coat|1 披肩|coat|2 雨衣|coat|1 军装大衣|coat|1 茧型大衣|coat|1 工装外套|coat|1 短夹克|coat|1 皮草|coat|1 羽绒背心|coat|1 冲锋衣|coat|2 抓绒衣|coat|1 蓑衣|coat|1 机能服|coat|1 发光服饰|coat|1 反光条服装|coat|1
连衣裙|dress|3 短裙|dress|3 吊带裙|dress|2 衬衫裙|dress|1 针织裙|dress|1 背心|dress|2 抹胸裙|dress|1 荷叶裙|dress|1 蓬蓬裙|dress|2 鱼尾裙|dress|1 不规则裙|dress|1 格裙|dress|2 纱裙|dress|2 围裙装|dress|2 背带裙|dress|1 连体衣|dress|1 罩衫裙|dress|1 束腰连衣裙|dress|1
制服|uniform|3 校服|uniform|3 水手服|uniform|2 军装|uniform|2 护士服|uniform|1 女仆装|uniform|1 飞行员制服|uniform|1 西装|uniform|3 贵族校服|uniform|1 修女服|uniform|1 巫女服|uniform|1 燕尾服|uniform|1 马甲|uniform|2
和服|traditional|2 羽织|traditional|1 汉服|traditional|2 旗袍|traditional|2 浴衣|traditional|2 唐装|traditional|1 十二单|traditional|1 袴|traditional|1 振袖|traditional|1 留袖|traditional|1 马面裙|traditional|1 藏袍|traditional|1 韩服|traditional|1
`],
['bottom','服装下身与全身','d',`
半身长裙|skirt|3 半身短裙|skirt|3 百褶裙|skirt|3 A字裙|skirt|2 半身裙|skirt|2 伞裙|skirt|2 包臀裙|skirt|1 格纹裙|skirt|2 网纱裙|skirt|2 皮裙|skirt|1 直筒裙|skirt|2
长裤|pants|3 牛仔裤|pants|3 短裤|pants|3 阔腿裤|pants|2 工装裤|pants|2 西裤|pants|2 打底裤|pants|2 喇叭裤|pants|1 锥形裤|pants|1 灯笼裤|pants|1 骑行裤|pants|1 哈伦裤|pants|1 纸袋裤|pants|1 紧身裤|pants|2 运动裤|pants|2
和服套装|robe|3 长袍|robe|3 汉服长衫|robe|2 道袍|robe|1 旗袍裙|robe|2 大褂|robe|1 振袖袍|robe|1 藏袍|robe|1
晚礼服|gown|2 婚纱|gown|2 舞裙|gown|2 公主裙|gown|2 拖尾礼服|gown|1 鱼尾礼服|gown|1 宫廷裙|gown|1 宴会裙|gown|1 礼服裙|gown|2
西装套装|suit|3 三件套|suit|1 制服套装|suit|2 运动套装|suit|2 燕尾服|suit|1 休闲套装|suit|1 工装套装|suit|1 马甲套装|suit|1 西装裙套|suit|1
过膝袜|leg|3 长筒袜|leg|2 丝袜|leg|3 短袜|leg|2 船袜|leg|1 条纹袜|leg|1 蕾丝袜|leg|1 堆堆袜|leg|1
连体裤|overall|2 工装连体衣|overall|1 背带裤|overall|2
羽绒服|winter|2 棉衣|winter|1 大衣下摆|winter|1
纱丽|ethnic|1 罩袍|ethnic|1 土耳其长袍|ethnic|1
腰带|detail|3 腰封|detail|1 裙撑|detail|1 衬裙|detail|1 腰包|detail|1 束带|detail|1
`],
['accessory','头饰配饰','d',`
草帽|hat|3 帽子|hat|3 礼帽|hat|2 渔夫帽|hat|2 贝雷帽|hat|2 鸭舌帽|hat|2 宽檐帽|hat|1 斗笠|hat|1 猫耳帽|hat|1 头盔|hat|2 水手帽|hat|1 巫师帽|hat|1 羽毛帽|hat|1
发带|hairacc|3 发卡|hairacc|2 发簪|hairacc|2 发箍|hairacc|2 蝴蝶结|hairacc|2 发夹|hairacc|3 头纱|hairacc|1 发绳|hairacc|1 发冠|hairacc|1 步摇|hairacc|1 假发|hairacc|1 编发绳|hairacc|1 发卷|hairacc|1 珠钗|hairacc|1
项链|jewel|3 耳环|jewel|3 戒指|jewel|3 手镯|jewel|2 胸针|jewel|1 腰链|jewel|1 脚链|jewel|1 宝石|jewel|2 吊坠|jewel|2 珍珠项链|jewel|2 玉佩|jewel|1 耳坠|jewel|2 银饰|jewel|2 金饰|jewel|2 水晶|jewel|2
围巾|scarf|3 丝巾|scarf|2 披肩|scarf|2 头巾|scarf|2 领巾|scarf|1 围脖|scarf|2 纱巾|scarf|1 羊毛围巾|scarf|2 方巾|scarf|1
眼镜|eyewear|3 墨镜|eyewear|3 单片眼镜|eyewear|1 护目镜|eyewear|2 圆框眼镜|eyewear|2 金丝眼镜|eyewear|1 平光镜|eyewear|1
挎包|bag|2 背包|bag|3 手提包|bag|2 帆布袋|bag|2 邮差包|bag|1 行李箱|bag|2 腰包|bag|1 手提箱|bag|1 双肩包|bag|2
手套|glove|2 长手套|glove|1 露指手套|glove|1 蕾丝手套|glove|1 皮质手套|glove|1 连指手套|glove|1
口罩|mask|1 面纱|mask|2 面具|mask|2 狐狸面具|mask|1 蕾丝面纱|mask|1 舞会面具|mask|1 面罩|mask|1
`],
['footwear','服装鞋袜','d',`
长靴|boot|3 短靴|boot|3 马丁靴|boot|2 过膝靴|boot|2 军靴|boot|1 雪地靴|boot|2 皮靴|boot|2 切尔西靴|boot|1 骑士靴|boot|1 高筒靴|boot|2 雨靴|boot|1 厚底靴|boot|1 高跟靴|boot|2
皮鞋|shoe|3 运动鞋|shoe|3 帆布鞋|shoe|3 高跟鞋|shoe|3 平底鞋|shoe|2 乐福鞋|shoe|1 玛丽珍鞋|shoe|1 牛津鞋|shoe|1 芭蕾鞋|shoe|1 板鞋|shoe|2 登山鞋|shoe|1 老爹鞋|shoe|2 豆豆鞋|shoe|1
长袜|sock|3 丝袜|sock|3 猫爪袜|sock|1
凉鞋|sandal|2 拖鞋|sandal|2 草鞋|sandal|1 木屐|sandal|2 凉拖|sandal|1 罗马鞋|sandal|1 人字拖|sandal|1 凉靴|sandal|1 亚麻草鞋|sandal|1
`],
['hair','发型发色','d',`
长发|style|3 短发|style|3 马尾|style|3 双马尾|style|3 麻花辫|style|2 卷发|style|3 直发|style|3 丸子头|style|2 波波头|style|2 公主切|style|1 姬发式|style|1 脏辫|style|1 盘发|style|2 双丸子头|style|1 侧辫|style|1 编发|style|2 刘海|style|3 发髻|style|2 编发盘头|style|1
黑发|color|3 棕发|color|3 金发|color|3 银发|color|3 红发|color|2 蓝发|color|2 紫发|color|2 粉发|color|2 白发|color|2 亚麻色|color|1 茶色|color|2 挑染|color|2 渐变发|color|1 雾蓝发|color|1 樱粉发|color|1 铂金发|color|1 栗色发|color|2 孔雀绿发|color|1 灰发|color|2 深棕发|color|2 浅金发|color|1
及腰长发|length|2 及肩长发|length|2 披肩发|length|2 超长发|length|1 齐耳短发|length|1 寸头|length|1 精灵短发|length|1 锅盖头|length|1 长卷发|length|2 波浪长发|length|2 直长发|length|2 短卷发|length|1 碎发|length|1 中长发|length|2
柔顺发丝|texture|2 蓬松发|texture|2 湿发|texture|1 凌乱发|texture|2 空气刘海|texture|2 齐刘海|texture|2 斜刘海|texture|1 高马尾|texture|2 炸毛|texture|1 贴头皮|texture|1 法式刘海|texture|1 八字刘海|texture|1 油性发丝|texture|1
荧光发|fantasy|1 光丝发|fantasy|1 透明发|fantasy|1
`],
['expression','表情神态','d',`
微笑|joy|3 笑容|joy|3 大笑|joy|2 浅笑|joy|2 眯眼笑|joy|2 弯眼|joy|1 咧嘴|joy|2 抿嘴笑|joy|1 莞尔|joy|1 会心一笑|joy|1
平静|calm|3 面无表情|calm|2 淡然|calm|2 安静|calm|3 凝视|calm|2 沉默|calm|2 若有所思|calm|1 放空|calm|2 木然|calm|1 出神|calm|2
难过|sad|3 流泪|sad|3 眼眶泛红|sad|2 低头|sad|3 咬唇|sad|2 皱眉|sad|2 落寞|sad|2 含泪|sad|2 垂眸|sad|2 哽咽|sad|1
专注|focus|3 认真|focus|3 蹙眉|focus|2 眼神锐利|focus|2 严肃|focus|2 凝神|focus|1 审视|focus|1
害羞|shy|3 脸红|shy|3 躲闪|shy|2 局促|shy|1 耳根发红|shy|1 眼神飘忽|shy|1 捂脸|shy|2 腼腆|shy|1
惊讶|surprise|2 瞪大眼|surprise|2 张嘴|surprise|1 错愕|surprise|1 呆住|surprise|2
`],
['pose','姿态动作','d',`
站立|stand|3 站着|stand|3 并肩站|stand|2 背手站|stand|1 叉腰|stand|2 倚墙|stand|2 侧身站|stand|2 踮脚|stand|2 单脚站立|stand|1 双手插兜|stand|2 抱臂|stand|2 昂首挺立|stand|1
坐着|sit|3 抱膝坐|sit|2 盘腿坐|sit|2 侧坐|sit|2 托腮|sit|2 靠着坐|sit|1 跪坐|sit|1 蹲坐|sit|1 翘腿|sit|2 托肘|sit|1 伏案坐|sit|1 瘫坐|sit|1
奔跑|move|3 走着|move|3 转身|move|3 回望|move|3 跳跃|move|2 伸手|move|2 弯腰|move|2 俯身|move|2 快走|move|2 旋转|move|2 踉跄|move|1 飞奔|move|2 冲出|move|1 掠过|move|2 蹦跳|move|1 滑步|move|1
挥手|gesture|3 指向|gesture|2 比手势|gesture|2 摊手|gesture|1 抬手|gesture|3 捧着|gesture|2 握住|gesture|2 抚摸|gesture|2 比心|gesture|1 招手|gesture|2 合十|gesture|1 拱手|gesture|1 掩面|gesture|1
倚靠|lean|3 靠着|lean|3 撑着|lean|2 伏案|lean|2 趴着|lean|2 仰躺|lean|2 蜷缩|lean|2 侧卧|lean|2 靠着门框|lean|1 趴在窗台|lean|2 扶手|lean|1
举剑|combat|2 拉弓|combat|2 格挡|combat|1 挥拳|combat|2 拔剑|combat|1 蓄力|combat|1 闪避|combat|1 挥剑|combat|2 举盾|combat|1
搭肩|intimate|2 牵手|intimate|3 依偎|intimate|3 拥抱|intimate|3 相拥|intimate|2 十指相扣|intimate|2 额头相抵|intimate|1 轻抚脸颊|intimate|1
`],
['prop','物件道具','d',`
雨伞|daily|3 杯子|daily|3 书包|daily|3 钥匙|daily|3 手机|daily|3 镜子|daily|2 梳子|daily|2 水壶|daily|2 提灯|daily|2 钱包|daily|2 手表|daily|2 相机|daily|3 扇子|daily|2 怀表|daily|2 手帕|daily|1 眼镜盒|daily|1 糖果盒|daily|1 药瓶|daily|1 扣子|daily|1
书本|tool|3 笔|tool|3 剪刀|tool|2 锤子|tool|2 螺丝刀|tool|1 锯子|tool|1 针线|tool|1 画笔|tool|3 调色盘|tool|2 尺子|tool|2 望远镜|tool|2 显微镜|tool|1 指南针|tool|2 天平|tool|1 罗盘|tool|1 卷尺|tool|1 钳子|tool|1
钢琴|music|3 吉他|music|3 小提琴|music|2 长笛|music|2 萨克斯|music|1 鼓|music|2 琵琶|music|2 二胡|music|1 手风琴|music|1 口琴|music|1 竖琴|music|1 大提琴|music|1 尤克里里|music|1 琴谱|music|2 节拍器|music|1
台灯|lighttool|3 灯笼|lighttool|3 蜡烛|lighttool|3 油灯|lighttool|2 路灯|lighttool|2 霓虹灯|lighttool|2 吊灯|lighttool|2 壁灯|lighttool|1 手电筒|lighttool|1 马灯|lighttool|1 孔明灯|lighttool|1 荧光棒|lighttool|1 灯串|lighttool|1
箱子|container|3 瓶子|container|3 木箱|container|2 铁盒|container|1 茶杯|container|2 花瓶|container|2 罐子|container|2 篮子|container|2 袋子|container|2 信封|container|3 行李箱|container|2 首饰盒|container|1 陶罐|container|1 竹篮|container|1 竹筒|container|1
信件|paper|3 报纸|paper|2 地图|paper|2 照片|paper|3 画作|paper|2 笔记本|paper|3 卡片|paper|1 海报|paper|1 书页|paper|2 明信片|paper|1 手稿|paper|1 卷轴|paper|1 书签|paper|1 便签|paper|2 扉页|paper|1
剑|weapon|3 弓|weapon|2 刀|weapon|2 长枪|weapon|1 盾|weapon|2 匕首|weapon|1 法杖|weapon|2 镰刀|weapon|1 弩|weapon|1 三叉戟|weapon|1 长鞭|weapon|1 双刀|weapon|1 短剑|weapon|1 战斧|weapon|1
风筝|toy|2 玩偶|toy|3 积木|toy|1 拼图|toy|1 陀螺|toy|1 气球|toy|2 风车|toy|1 拨浪鼓|toy|1 魔方|toy|1 不倒翁|toy|1 纸飞机|toy|2 玻璃球|toy|1 木偶|toy|1
`],
['food','食物饮品','d',`
咖啡|drink|3 茶|drink|3 果汁|drink|2 牛奶|drink|3 汽水|drink|2 热可可|drink|2 奶茶|drink|3 清酒|drink|1 啤酒|drink|2 柠檬水|drink|2 酸梅汤|drink|1 抹茶|drink|2 拿铁|drink|3 气泡水|drink|2 冰茶|drink|2 果酒|drink|1 豆浆|drink|2
蛋糕|sweet|3 冰淇淋|sweet|3 甜甜圈|sweet|2 布丁|sweet|2 马卡龙|sweet|1 泡芙|sweet|2 糖果|sweet|3 饼干|sweet|2 提拉米苏|sweet|1 可丽饼|sweet|1 铜锣烧|sweet|1 大福|sweet|1 千层蛋糕|sweet|1 舒芙蕾|sweet|1 刨冰|sweet|2 月饼|sweet|2 红豆糕|sweet|1 绿豆糕|sweet|1
面包|meal|3 拉面|meal|3 寿司|meal|2 咖喱|meal|2 披萨|meal|2 汉堡|meal|2 饺子|meal|3 汤面|meal|2 便当|meal|2 沙拉|meal|2 寿喜烧|meal|1 烤串|meal|2 炖菜|meal|1 蛋包饭|meal|2 乌冬面|meal|2 三明治|meal|3 火锅|meal|2
苹果|fruit|3 草莓|fruit|3 橙子|fruit|2 葡萄|fruit|3 樱桃|fruit|2 香蕉|fruit|3 西瓜|fruit|2 桃子|fruit|2 柠檬|fruit|2 柿子|fruit|1 石榴|fruit|1 蓝莓|fruit|2 芒果|fruit|2 菠萝|fruit|2 梨|fruit|2 枇杷|fruit|1
薯片|snack|2 坚果|snack|2 爆米花|snack|2 巧克力|snack|3 果干|snack|1 曲奇|snack|2 海苔|snack|1 瓜子|snack|2 花生|snack|2 奶酪|snack|1 薯条|snack|2 洋葱圈|snack|1 米饼|snack|1
`],
['plant','植物自然物','d',`
樱花|flower|3 向日葵|flower|3 玫瑰|flower|3 雏菊|flower|2 百合|flower|2 郁金香|flower|2 紫罗兰|flower|1 梅花|flower|2 荷花|flower|2 桂花|flower|2 风铃草|flower|1 铃兰|flower|1 绣球|flower|2 彼岸花|flower|1 山茶|flower|1 牡丹|flower|2 茉莉|flower|2 丁香|flower|1 芍药|flower|1 木槿|flower|1 栀子|flower|1 蔷薇|flower|2 山茶花|flower|1
松树|tree|3 柳树|tree|3 枫树|tree|3 银杏|tree|2 樱花树|tree|2 橡树|tree|2 竹子|tree|3 棕榈|tree|2 白桦|tree|2 梧桐|tree|1 榕树|tree|1 红杉|tree|1 榉树|tree|1 椴树|tree|1 胡杨|tree|1 柏树|tree|2
小草|grass|3 草坪|grass|2 芦苇|grass|2 狗尾草|grass|1 三叶草|grass|1 芒草|grass|1 苔藓|grass|2 蕨类|grass|1 车前草|grass|1 蒲公英|grass|2
荷叶|waterplant|2 睡莲|waterplant|2 水草|waterplant|1 浮萍|waterplant|1 菖蒲|waterplant|1 菱角|waterplant|1 水生鸢尾|waterplant|1 水葫芦|waterplant|1
高山杜鹃|mountainplant|1 雪莲|mountainplant|1 龙胆|mountainplant|1 报春花|mountainplant|1 雪绒花|mountainplant|1 高山苔|mountainplant|1
仙人掌|cactus|2 多肉|cactus|2 芦荟|cactus|1 龙舌兰|cactus|1 龟背竹|cactus|1 仙人球|cactus|1
藤蔓|vine|2 爬山虎|vine|1 常春藤|vine|1 紫藤|vine|2 凌霄|vine|1 藤花|vine|1
松果|seed|1 种子|seed|2 蒲公英绒|seed|1 麦穗|seed|2 莲子|seed|1 橡果|seed|1
`],
['color','色彩配色','d',`
暖金|warm|3 暖橙|warm|3 米白|warm|3 奶油色|warm|2 赭石|warm|1 琥珀|warm|2 珊瑚色|warm|2 砖红|warm|1 杏色|warm|2 焦糖色|warm|1
雾蓝|cool|3 冷白|cool|3 灰蓝|cool|2 靛蓝|cool|2 青绿|cool|2 薄荷绿|cool|2 紫罗兰|cool|1 藏青|cool|2 孔雀蓝|cool|1 冰蓝|cool|2 银灰|cool|3
黑白|neutral|3 灰色|neutral|3 米色|neutral|3 棕色|neutral|3 驼色|neutral|2 象牙白|neutral|2 深褐|neutral|2 燕麦色|neutral|1 炭灰|neutral|1
高饱和|bright|2 撞色|bright|2 鲜红|bright|2 明黄|bright|2 亮蓝|bright|2 翠绿|bright|2 荧光粉|bright|1
低饱和|dark|2 墨绿|dark|2 藏蓝|dark|2 暗红|dark|2 烟灰|dark|1
`],
['material','材质质感','d',`
棉麻|fabric|3 丝绸|fabric|3 皮革|fabric|3 羊毛|fabric|2 蕾丝|fabric|2 天鹅绒|fabric|2 帆布|fabric|2 呢绒|fabric|1 纱|fabric|3 欧根纱|fabric|1 灯芯绒|fabric|1
黄铜|metal|3 铁|metal|3 不锈钢|metal|2 银|metal|3 青铜|metal|2 锡|metal|1 铝|metal|1 铸铁|metal|1 金箔|metal|1 拉丝金属|metal|1
玻璃|glass|3 陶瓷|glass|3 水晶|glass|2 磨砂玻璃|glass|2 搪瓷|glass|1 琉璃|glass|2 彩绘玻璃|glass|1 玻璃珠|glass|1
原木|wood|3 木头|wood|3 竹材|wood|2 软木|wood|1 胡桃木|wood|2 橡木|wood|1 榉木|wood|1 沉木|wood|1
大理石|stone|3 石材|stone|2 砂岩|stone|1 青石|stone|1 花岗岩|stone|1 玉石|stone|2 砖石|stone|1
纸张|paper|3 卡纸|paper|2 宣纸|paper|2 牛皮纸|paper|1 瓦楞纸|paper|1 和纸|paper|1
水|liquid|3 露珠|liquid|2 油|liquid|2 墨汁|liquid|1 蜂蜜|liquid|2 树脂|liquid|1
`],
['light','光线氛围词','d',`
自然光|natural|3 天光|natural|3 晨光|natural|3 午后光|natural|2 夕阳|natural|3 月光|natural|3 星光|natural|2 云隙光|natural|2 丁达尔|natural|2 破晓光|natural|1 霞光|natural|2 日晕|natural|1
霓虹|artificial|3 灯光|artificial|3 烛光|artificial|3 台灯光|artificial|2 路灯|artificial|2 橱窗光|artificial|1 屏幕光|artificial|2 篝火光|artificial|2 灯笼光|artificial|2 车灯|artificial|2 闪光灯|artificial|1
柔光|soft|3 散射光|soft|2 柔焦|soft|1 朦胧光|soft|2 暖雾光|soft|1 奶白光|soft|1
硬光|hard|2 侧光|hard|3 逆光|hard|3 顶光|hard|2 轮廓光|hard|2 束光|hard|1
金色光|mood|2 冷光|mood|3 黄昏光|mood|2 夜色光|mood|2 剪影光|mood|2 体积光|mood|1 圣光|mood|1 辉光|mood|1 光斑|mood|2 丁达尔效应|mood|1
`],
['mood','情绪母题','d',`
温暖|warm|3 治愈|warm|3 温馨|warm|2 安心|warm|2 松弛|warm|2 甜|warm|2 惬意|warm|2 归属感|warm|1
孤独|lonely|3 疏离|lonely|2 寂寥|lonely|1 空旷|lonely|2 落寞|lonely|2 冷清|lonely|2 物哀|lonely|1
热闹|lively|3 欢快|lively|2 雀跃|lively|2 兴奋|lively|2 鲜活|lively|2 喧闹|lively|2 狂欢|lively|1
宁静|calm|3 平静|calm|3 安详|calm|2 舒缓|calm|2 空灵|calm|2 禅意|calm|1
神秘|mystery|3 未知|mystery|2 诡谲|mystery|1 幽暗|mystery|2 超现实|mystery|2 梦境|mystery|3 荒诞|mystery|1
`]
];

// 人工成套搭配组：组内词"常同框"，是共现边的主来源（自产数据，人工常识+画面搭配，非受限数据统计）。
// 建图脚本只取两端都在自有词库内的词连边；带"✦"标记的词若不在库会自动忽略。
const ROLL_GROUPS=[
'海边 沙滩 遮阳伞 汽水 冲浪板 贝壳 海鸥 日出 日落 礁石',
'咖啡馆 拿铁 窗边 书本 猫 暖光 吧台 笔记本',
'夏日祭 浴衣 团子 灯笼 烟花 木屐 庙会 牵手',
'初雪 围巾 热可可 木屐 暖光 雪后 情侣 暖金',
'森林 树荫 苔藓 溪流 阳光 蘑菇 鹿 林间空地',
'教室 制服 黑板 书本 窗边 课桌 读书 午后光',
'雨夜 霓虹 雨后 雨伞 街道 便利店 湿地面 冷光',
'书房 台灯 书本 眼镜 咖啡 猫 书架 安静',
'天文台 望远镜 星空 深夜 观星 星轨 银河',
'花店 花束 阳光 围裙 剪刀 木板 插花 木箱',
'舞台 聚光灯 舞者 礼服 观众席 音乐 小提琴 兴奋',
'厨房 围裙 蒸汽 厨师 面包 烤面包 餐桌 温暖',
'车站 行李箱 站台 列车 告别 拥抱 旅人 赶路',
'果园 苹果树 竹篮 阳光 草帽 采摘 苹果 田野',
'图书馆 书架 自习室 安静 书页 台灯 读书 猫头鹰',
'露营 帐篷 篝火 星空 睡袋 森林 夜游 夜色光',
'樱花道 樱花 花瓣 春天 和服 相机 赏樱 飘落',
'机械师 机械臂 齿轮 工坊 护目镜 扳手 机器人 工作室',
'灯塔 海边 礁石 海鸥 黄昏 暴风雨 渔港 帆船',
'温室 植物 水壶 阳光 园丁 花盆 浇花 花房',
'剧场 帷幕 舞台 礼服 观众席 谢幕 电影感 戏剧',
'甜品店 蛋糕 咖啡 奶油色 微笑 窗边 马卡龙 布丁',
'摄影 相机 街头 光影 黑白摄影 长曝光 抓拍 纪实',
'雪原 雪峰 滑雪板 羽绒服 手套 寒冬 飘雪 冷光',
'海边小镇 渔村 码头 渔船 海鸥 夕阳 渔港 贝壳',
'庭院 藤蔓 石桌 茶 猫 午后光 宁静 光斑',
'地铁站 车厢 通勤 上班族 手机 清晨 人群 霓虹灯',
'古城墙 老街 灯笼 庙会 春节 新年 红灯 热闹',
'钢琴 琴谱 音乐厅 演奏 聚光灯 礼服 音符 专注',
'花田 油菜花田 春风 蝴蝶 草帽 野餐 晴空 明黄',
'洞穴 水晶 火把 探险家 幽暗 神秘 石壁 钟乳石',
'阳台 多肉 花盆 晒太阳 猫 午后 微风 松弛',
'操场 奔跑 运动服 跳跃 青春 阳光 欢呼 热闹',
'画室 画布 调色盘 画笔 颜料 阳光 画家 创作',
'车站月台 黄昏 列车 行李 回望 告别 余晖 寂寥'
];

// 硬互斥表：跨槽的明显时空/物理冲突对（人工常识，可增删）。两端都在库内且不同槽。
const ROLL_MUTEX=[
['盛夏','初雪'],['盛夏','暴雪'],['盛夏','残雪'],['隆冬','骤雨'],['隆冬','雷电'],
['深夜','晨光'],['深夜','破晓光'],['午夜','午后光'],['正午','烛光'],['清晨','霓虹'],
['黎明','月光'],['凌晨','夕阳'],['黄昏','破晓光'],['白昼','星光'],
['教室','冲浪'],['图书馆','狂欢'],['卧室','登山'],['书房','野炊'],
['暴风雨','野餐'],['台风','放风筝'],['暴雪','露营'],['狂风','孔明灯'],['冰雹','赏花'],
['初雪','盛夏'],['雪后','三伏天'],['残雪','樱花季'],
['废墟','泛舟'],['雪峰','冲浪'],['冰川','盛夏'],
['午后光','月夜'],['日光下','萤火虫'],['星光','正午'],
['寒冬','凉鞋'],['盛夏','羽绒服'],['三伏天','棉衣'],['雪季','草鞋'],
['深秋','樱花'],['三伏天','雪莲'],['红叶季','踏青'],
['咖啡馆','观星'],['地下室','天光'],['车厢','冲浪'],
['婚纱','狂欢节'],['丰收节','雪莲']
];

// ---------- 词库解析：把槽位定义解析成运行时结构（纯本地，零请求） ----------
// ROLL_WORDS: [{w:词面, s:槽id, c:簇id, f:频度3/2/1}]；ROLL_BY_SLOT / ROLL_BY_WORD 为索引。
const ROLL_WORDS=[];
const ROLL_BY_SLOT={};
const ROLL_BY_WORD=Object.create(null);
ROLL_SLOT_DEFS.forEach(def=>{
  const [sid,name,layer,raw]=def;
  ROLL_BY_SLOT[sid]={name,layer,words:[]};
  String(raw).trim().split(/\s+/).forEach(tok=>{
    if(!tok)return;
    const [w,c,f]=tok.split('|');
    if(!w)return;
    const it={w,s:sid,c:c||'x',f:parseInt(f,10)||1};
    ROLL_WORDS.push(it);
    ROLL_BY_SLOT[sid].words.push(it);
    (ROLL_BY_WORD[w]||(ROLL_BY_WORD[w]=[])).push(it);
  });
});
const ROLL_SLOT_IDS=ROLL_SLOT_DEFS.map(d=>d[0]);
const ROLL_SKELETON=ROLL_SLOT_IDS.filter(id=>ROLL_BY_SLOT[id].layer==='s');
const ROLL_DETAIL=ROLL_SLOT_IDS.filter(id=>ROLL_BY_SLOT[id].layer==='d');
// 词池去重计数（同一词面可能落在多个槽，索引保留多处；统计按词面去重）
const ROLL_UNIQUE_WORDS=Object.keys(ROLL_BY_WORD);
// 词库统计（交付说明用）
function rollLexStats(){
  const perSlot={};let total=0;
  ROLL_SLOT_IDS.forEach(id=>{perSlot[id]={name:ROLL_BY_SLOT[id].name,layer:ROLL_BY_SLOT[id].layer,n:ROLL_BY_SLOT[id].words.length};total+=ROLL_BY_SLOT[id].words.length});
  return {perSlot,total,unique:ROLL_UNIQUE_WORDS.length};
}
