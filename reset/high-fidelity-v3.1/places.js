// Distances use approximate coordinates. Costs are planning allowances per person in JPY.
const photos = {tokyo:'assets/tokyo.jpg', temple:'assets/temple.jpg', kyoto:'assets/kyoto.jpg', dusk:'assets/dusk.jpg', street:'assets/street.jpg', night:'assets/night.jpg', detail:'assets/detail.jpg', skyline:'assets/hero.jpg'};
const guides = {
  east:'https://www.gotokyo.org/en/destinations/eastern-tokyo/asakusa/index.html',
  west:'https://www.gotokyo.org/en/destinations/western-tokyo/shinjuku/index.html',
  coffee:'https://www.gotokyo.org/en/destinations/eastern-tokyo/kiyosumi-shirakawa/index.html',
  garden:'https://www.gotokyo.org/en/story/guide/find-peace-in-a-japanese-garden/index.html',
  lifestyle:'https://www.gotokyo.org/en/destinations/western-tokyo/daikanyama/',
  kyoto:'https://kyoto.travel/en/'
};
const cities = {
  '东京':{english:'Tokyo',image:'tokyo',groups:['浅草・藏前','上野・谷中','新宿','清澄白河・两国','神宫前・涩谷','丸之内・银座','芝公园・六本木']},
  '京都':{english:'Kyoto',image:'kyoto',groups:['东山','祇园・河原町','岚山','伏见','京都站・梅小路']}
};
const places = {};
function place(id, city, area, name, kind, tags, lat, lon, minutes, cost, indoors, photo, source, desc, station) {
  places[id] = {id,city,area,name,kind,tags:tags.split(' '),lat,lon,minutes,cost,indoors,photo,source:guides[source],desc,station};
}
place('senso','东京',0,'浅草寺','街区','文化 摄影',35.7148,139.7967,60,0,false,'temple','east','从雷门走入仲见世。想避开最喧闹的路段，可以从寺院西侧的小街绕回来。','浅草站');
place('sumida','东京',0,'隅田川步道','散步','散步 摄影',35.7093,139.8009,45,0,false,'dusk','east','沿水走一小段，看桥和对岸的天际线。天色好时，可以把它留给傍晚。','浅草站');
place('kappa','东京',0,'合羽桥道具街','街区','生活 美食 购物',35.7137,139.7888,55,0,false,'street','east','厨具、食器和橱窗里的食物模型，留一点时间进自己喜欢的小店。','田原町站');
place('kuracafe','东京',0,'藏前咖啡散步','咖啡','咖啡 生活 美食',35.7042,139.7916,45,1100,true,'detail','east','从藏前站一带挑间有座位的咖啡店。这里推荐街区，店铺可到现场再选。','藏前站');
place('ueno','东京',1,'上野公园','散步','散步 亲子 摄影',35.7156,139.7741,65,0,false,'street','garden','把公园当作一段自在的步行，经过不忍池，找个想坐下的地方。','上野站');
place('tnm','东京',1,'东京国立博物馆','展览','文化 室内 亲子',35.7189,139.7765,105,1000,true,'temple','east','想看日本艺术，可以集中看本馆一两层。开放日和票价以馆方为准。','上野站');
place('yanaka','东京',1,'谷中银座','街区','生活 购物 美食 摄影',35.7275,139.7658,50,800,false,'detail','east','由夕阳阶梯走进商店街，闲逛时可以挑一份小吃。','日暮里站');
place('yanacafe','东京',1,'谷中喫茶休息','咖啡','咖啡 生活 美食',35.7261,139.7683,45,1000,true,'street','east','把商店街附近的喫茶店留作歇脚选择，座位和营业以现场为准。','日暮里站');
place('garden','东京',2,'新宿御苑','散步','散步 摄影 亲子',35.6852,139.7100,75,500,false,'street','garden','上午留给庭园，绕池走一段。确认开放日期与入口，再决定走多远。','新宿御苑前站');
place('metro','东京',2,'都厅南展望室','观景','高处 摄影 夜景 室内',35.6896,139.6921,60,0,true,'skyline','west','想从高处看城，西新宿是一个候选。入场和排队需在当天确认。','都厅前站');
place('omoide','东京',2,'思出横丁一带','街区','美食 生活 摄影 夜景',35.6929,139.6996,45,1000,false,'night','west','去新宿西口途中看看灯箱和巷口。要用餐时再决定是否进店。','新宿站西口');
place('westcafe','东京',2,'新宿西口喫茶','咖啡','咖啡 美食 生活',35.6911,139.6978,40,1000,true,'detail','west','保留一段坐着的时间，在西口一带现选营业、有空位的店。','新宿站西口');
place('central','东京',2,'新宿中央公园','散步','散步 摄影 亲子',35.6891,139.6896,35,0,false,'street','west','都厅旁的树荫和长椅，适合留一小段不用赶路的空白。','都厅前站');
place('bookwest','东京',2,'纪伊国屋书店 新宿本店','书店','文化 室内 购物',35.6913,139.7025,45,0,true,'detail','west','下雨时可以看看杂志和画册，购物自选。请先确认营业。','新宿三丁目站');
place('kiyo','东京',3,'清澄庭园','散步','散步 摄影',35.6795,139.7979,60,300,false,'street','garden','池边与松树值得慢看。想少走路，可留在入口附近的一侧。','清澄白河站');
place('roast','东京',3,'清澄白河咖啡街区','咖啡','咖啡 美食 生活',35.6769,139.7994,55,1100,true,'detail','coffee','在旧仓库和住宅之间找烘焙店，选一间坐下，留时间给附近巷子。','清澄白河站');
place('mot','东京',3,'东京都现代美术馆','展览','文化 室内 摄影',35.6791,139.8080,105,1500,true,'street','coffee','先选一个感兴趣的展，再逛书店。展期和费用需看馆方页面。','清澄白河站');
place('hokusai','东京',3,'墨田北斋美术馆','展览','文化 室内',35.6967,139.8004,75,1000,true,'temple','coffee','用一小段时间看浮世绘和北斋的城市视角，可与两国一带一起安排。','两国站');
place('meiji','东京',4,'明治神宫','散步','文化 散步 摄影',35.6764,139.6993,70,0,false,'temple','lifestyle','由原宿端入内，在参道的树影里走一段，再决定是否去热闹的街区。','原宿站');
place('sky','东京',4,'SHIBUYA SKY','观景','高处 夜景 摄影',35.6585,139.7022,80,3500,false,'tokyo','lifestyle','把高处的天色作为当天主体验。需核对门票、余位及屋顶开放。','涩谷站');
place('tsite','东京',4,'代官山 T-SITE','书店','文化 咖啡 生活 室内',35.6492,139.6993,60,1000,true,'detail','lifestyle','翻书、看设计杂志，想休息时再喝一杯。可把整段午后留在代官山。','代官山站');
place('shib','东京',4,'涩谷站前与坂道','街区','摄影 夜景 购物 生活',35.6595,139.7005,45,0,false,'night','lifestyle','从站前广场走到旁边的坡道，换一个高度观察过街的人流。','涩谷站');
place('maru','东京',5,'东京站丸之内广场','街区','摄影 文化 散步',35.6812,139.7653,45,0,false,'dusk','east','站外的红砖立面和来往的人适合拍照，回程日也容易留有余量。','东京站');
place('kitte','东京',5,'丸之内 KITTE','街区','购物 室内 摄影 美食',35.6799,139.7649,55,0,true,'skyline','east','逛旧邮局改造的建筑。时间够再选一家店吃饭或喝咖啡。','东京站');
place('hibi','东京',5,'日比谷公园','散步','散步 亲子 摄影',35.6746,139.7568,45,0,false,'street','garden','在银座和丸之内之间找一段绿地，午饭后慢走或坐一会儿。','日比谷站');
place('ginza','东京',5,'银座文具与喫茶','咖啡','咖啡 购物 生活 室内',35.6723,139.7661,60,1500,true,'detail','lifestyle','逛文具店后留一段喫茶时间。街区推荐，价格和座位要现场确认。','银座站');
place('shiba','东京',6,'芝公园','散步','摄影 散步 夜景',35.6552,139.7497,45,0,false,'tokyo','garden','在塔下看光线变化，地面也有不少看得见东京塔的角度。','芝公园站');
place('mori','东京',6,'森美术馆','展览','文化 室内 摄影',35.6604,139.7292,95,2200,true,'dusk','lifestyle','把一个展览作为半天的中心，另给附近散步留出余量。','六本木站');
place('zojo','东京',6,'增上寺','街区','文化 摄影 散步',35.6575,139.7483,45,0,false,'tokyo','garden','从寺院的低矮屋檐望向东京塔，路上可以把芝公园一起走完。','大门站');
place('kiyomizu','京都',0,'清水寺','街区','文化 摄影',34.9949,135.7850,80,600,false,'kyoto','kyoto','给清水坂和寺院留一个上午。坡路较多，慢慢走。','五条坂巴士站');
place('ninen','京都',0,'二年坂与八坂塔','街区','生活 文化 摄影 购物',34.9980,135.7804,55,0,false,'kyoto','kyoto','从东山的小坡往下走，挑喜欢的街角停一停。','清水道巴士站');
place('sannen','京都',0,'东山喫茶','咖啡','咖啡 美食 生活',34.9971,135.7800,45,1100,true,'kyoto','kyoto','选一家坐得住的茶屋，在坡路中间留一点休息。','清水道巴士站');
place('gion','京都',1,'祇园白川','散步','散步 夜景 摄影',35.0056,135.7722,50,0,false,'kyoto','kyoto','沿白川的公共步道走，经小桥看看水边。尊重街巷拍摄限制。','祇园四条站');
place('nishiki','京都',1,'锦市场','街区','美食 生活 购物',35.0050,135.7648,65,1800,true,'kyoto','kyoto','挑少量想尝的小食，逛完再坐下来吃午饭。','四条站');
place('kamogawa','京都',1,'鸭川河岸','散步','散步 摄影 亲子',35.0038,135.7720,45,0,false,'kyoto','kyoto','在四条桥附近找一段河岸，给傍晚留白。','祇园四条站');
place('arashi','京都',2,'岚山渡月桥','散步','散步 摄影 亲子',35.0129,135.6778,55,0,false,'kyoto','kyoto','过桥看河谷，想少走路时就在河岸停一会儿。','岚山站');
place('tenryu','京都',2,'天龙寺庭园','街区','文化 散步 摄影',35.0158,135.6739,75,800,false,'kyoto','kyoto','留出时间看曹源池的借景，再沿附近小路走走。','岚山站');
place('aracafe','京都',2,'岚山站前喫茶','咖啡','咖啡 美食 生活',35.0140,135.6776,45,1200,true,'kyoto','kyoto','把热闹区域里的一个座位当作一天的休息点。','岚山站');
place('inari','京都',3,'伏见稻荷大社','散步','文化 摄影 散步',34.9671,135.7727,75,0,false,'kyoto','kyoto','先走一段鸟居步道，随时按体力折返。','稻荷站');
place('fushimi','京都',3,'伏见酒藏街区','街区','文化 美食 生活',34.9304,135.7603,70,1500,false,'kyoto','kyoto','沿旧酒藏和运河一带走走。想参观时先核对营业与年龄限制。','中书岛站');
place('gekkeikan','京都',3,'月桂冠大仓纪念馆','展览','文化 室内',34.9301,135.7617,60,800,true,'kyoto','kyoto','看当地酿造历史。无需把品饮作为参观的前提。','中书岛站');
place('kstation','京都',4,'京都站 空中径路','观景','高处 摄影 室内',34.9858,135.7588,45,0,true,'kyoto','kyoto','留给到达或回程前的一点时间，从站内看看城市。','京都站');
place('rail','京都',4,'京都铁道博物馆','展览','亲子 文化 室内',34.9878,135.7436,100,1800,true,'kyoto','kyoto','如果有小朋友同行，可以给车库与展示各留一段时间。','梅小路京都西站');
place('umekoji','京都',4,'梅小路公园','散步','亲子 散步',34.9875,135.7457,45,0,false,'kyoto','kyoto','在车站与博物馆之间留个可以自由活动的绿地。','梅小路京都西站');

// Official visitor pages checked on 2026-12-01. Schedules remain provisional.
const venueFacts = {
  tnm:{
    url:'https://www.tnm.jp/modules/r_free_page/index.php?id=113-1&lang=en',
    checked:'2026-12-01',
    note:'馆方列出通常周一休馆，节假日与个别展期有例外。请核对当天开放及票种。',
    usuallyClosed:[1],
    conservativeEnd:1020
  },
  metro:{
    url:'https://www.english.metro.tokyo.lg.jp/w/000-101-000542',
    checked:'2026-12-01',
    note:'都厅官网列出展望室免费。南北展望室开放与临时关闭需要现场核对。'
  },
  kiyomizu:{
    url:'https://ja.kyoto.travel/tourism/single01.php?category_id=7&tourism_id=267',
    checked:'2026-12-01',
    note:'京都市官方地点资料。节庆夜间开放、门票和入场时间请核对寺方。'
  }
};
