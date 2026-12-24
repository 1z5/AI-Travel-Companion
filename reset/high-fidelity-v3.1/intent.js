// Only structured constraints from the traveller can change eligibility or money.
const tagWords = {
  咖啡:/咖啡馆|咖啡店|咖啡|喫茶|cafe|coffee|拿铁|手冲|烘豆/i,
  高处:/高处|楼顶|观景台|展望室|俯瞰|上楼|登高|登顶|高空/,
  散步:/散步|公园|庭园|自然|绿地|慢走|河边|河岸/,
  摄影:/摄影|拍照|照相|镜头|拍东京|拍夜|拍日落/,
  文化:/文化|艺术|展览|看展|神社|寺庙|建筑|美术|博物馆|书店|画册/,
  美食:/美食|小吃|餐厅|拉面|寿司|食肆|吃点|吃饭/,
  生活:/当地生活|小店|社区|街巷|街区|古着/,
  夜景:/夜景|灯亮|亮起来|霓虹|夜色/,
  购物:/购物|买东西|逛街|古着|文具|杂货/,
  亲子:/小孩|儿童|亲子|孩子|宝宝|带娃/,
  酒精:/酒吧|酒精|酒藏|喝酒|品酒/,
  户外:/户外|露天/,
  室内:/室内|避雨/
};
const values = set => [...new Set(set)];
const unnegated = /(?:不是不|并非不|不一定不)$/;
const negative = /(?:不用(?:去|看)?|不(?:再|太)?(?:喜欢|想|去|要|爬|逛|看|喝|吃|拍|需要|考虑|接受|参加|安排|打算|愿意|进)|别(?:去|逛|看|安排)?|避开|跳过|排除|拒绝|对.{0,6}没兴趣|不要安排)([^。！？；]*)$/;
const want = /想|希望|喜欢|优先|愿望|偏爱|只要|必去|专程|一定|务必|必须|只想|非去/;
const strong = /专程|一定要|必去|必须|只想|只去|务必/;
function clausesOf(text) {
  return text.split(/[。！？；;\n，,](?!\d{3}(?:\D|$))|(?=但(?:是|想|还|更|不)|不过|只想|只去|改成|换成|改去|(?:我|还|也|又)(?:更)?想)/);
}
function matchPolarity(clause, match) {
  const before = clause.slice(0, match.index);
  const after = clause.slice(match.index + match[0].length);
  const negativeHit = before.match(negative);
  if (/^(?:[和、与][^。，]*)?(?:我)?(?:不喜欢|不想去|都不要|没兴趣|都不去)/.test(after)) return 'exclude';
  if (negativeHit && !unnegated.test(before.slice(0, negativeHit.index + 1))) {
    const tail = negativeHit[1].replace(/^(?:去|要|看|喝|吃|逛|再|安排|登|从|任何|那种|太多|涉及|去往|一个|一家|跟|到|在|进)+/, '');
    // A new positive verb ends the negative scope, including without punctuation.
    if (!/而是|改去|改成|换成|(?:^|[^不])(?:更想|还想|想要|想去|想找|想逛|想拍|喜欢|偏爱)/.test(tail)) return 'exclude';
  }
  return strong.test(before) ? 'strong' : 'prefer';
}
function intentPreferences(text, tags, model, catalog) {
  const matches = [];
  const conditions=[];
  const unconditional=text.replace(/(?:如果|假如|要是|万一)[^。！？；;\n]*(?:[。！？；;]|$)/g, sentence=>{
    const condition=sentence.replace(/[。！？；;]$/,'').trim();
    conditions.push(condition);
    return '。';
  });
  const covered=clausesOf(unconditional);
  const scopeOf=clause=>/今天|此刻|现在|这会儿|这一段/.test(clause)?'temporary':/一直|一向|平时|长期/.test(clause)?'ongoing':'travel';
  let scope='travel';
  const vocabulary = [...Object.entries(tagWords).map(([tag,word])=>({tag,word})),
    ...catalog.map(p=>({place:p.id,word:new RegExp(p.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}))];
  for (const clause of covered) {
    const explicit=scopeOf(clause);
    if(explicit!=='travel') scope=explicit;
    else if(!/^(?:只想|只去)/.test(clause)) scope='travel';
    for (const {tag,place,word} of vocabulary) {
      for (const match of clause.matchAll(new RegExp(word.source, word.flags.replace('g','')+'g'))) {
        matches.push({tag,place,polarity:matchPolarity(clause,match),scope,evidence:clause.trim()});
      }
    }
  }
  // A model suggestion may add a preference only with verifiable exact evidence and affirmative wording.
  for (const hint of model?.hints || []) {
    if (!tagWords[hint.tag] || typeof hint.evidence!=='string' || hint.evidence.length<2) continue;
    const clause=covered.find(part=>part.includes(hint.evidence));
    if (!clause || !want.test(clause) || /不|没|别|避免|避开|跳过|排除|如果|假如|同事说|听说|少走|多走|省钱|预算/.test(clause)) continue;
    if (matchPolarity(clause,{index:clause.indexOf(hint.evidence),0:hint.evidence})==='exclude') continue;
    matches.push({tag:hint.tag,polarity:'prefer',evidence:hint.evidence,by:'model',scope:scopeOf(clause)});
  }
  const excluded = values(matches.filter(m=>m.tag&&m.polarity==='exclude').map(m=>m.tag));
  const excludedPlaces = values(matches.filter(m=>m.place&&m.polarity==='exclude').map(m=>m.place));
  const strongTags = values(matches.filter(m=>m.tag&&m.polarity==='strong'&&!excluded.includes(m.tag)).map(m=>m.tag));
  const positives = values([...tags,...matches.filter(m=>m.tag&&m.polarity!=='exclude').map(m=>m.tag)].filter(x=>!excluded.includes(x)));
  return {tags:positives,excluded,excludedPlaces,strongTags,desiredPlaces:values(matches.filter(m=>m.place&&m.polarity!=='exclude'&&!excludedPlaces.includes(m.place)).map(m=>m.place)),
    scoped:matches.filter(m=>m.scope!=='travel'),
    exclusive:covered.some(c=>/只想|只去/.test(c)&&!/如果|假如|要是|万一/.test(c)) ? strongTags : [],matches,conditions,
    conflicts:excluded.filter(x=>tags.includes(x)||matches.some(m=>m.tag===x&&m.polarity!=='exclude'))};
}
const periodName = {trip:'整趟',day:'每天',stop:'单次',unknown:'周期待确认'};
const unitName = {person:'人均',group:'全同行',unknown:'人数口径待确认'};
const budgetLabel = b => [periodName[b.period], unitName[b.unit],Number(b.amount).toLocaleString('zh-CN')+(b.currency==='JPY'?' 日元':b.currency==='CNY'?' 元人民币':'（币种待确认）')].join(' · ');
function readBudgets(text, company) {
  const normalized=text.normalize('NFKC');
  const chunks=normalized.split(/[。！？；;\n，]|,(?!\d{3}\b)|(?<=日元|JPY|円|人民币|CNY|元)\s*(?=每天|每日|每人|人均|总预算|单次|每次|最多)/i);
  const budgets=[];
  for (const clause of chunks) {
    const daily=/每天|一天|每日|日均/.test(clause);
    const trip=/总预算|总共|全程|整趟|整次旅行|整个旅行/.test(clause);
    if (!daily && !trip && !/预算|花费|开销|消费|最多|上限|以下|以内|不超过|封顶|单次|每次|每人|人均|合计|能花|只花/.test(clause)) continue;
    const period=daily?'day':trip?'trip':
      /单次|每次|一顿|每顿|门票|单笔|这一项|这次只|这次消费/.test(clause)?'stop':'unknown';
    for (const m of clause.matchAll(/(JPY|CNY|RMB|¥|円|日元|人民币)?\s*(\d{1,3}(?:,\d{3})+|\d{1,8}(?:\.\d+)?)\s*(万|千)?\s*(元\s*人民币|日元|円|JPY|人民币|CNY|RMB|元)?/gi)) {
      const prefix=clause.slice(0,m.index), suffix=clause.slice(m.index+m[0].length);
      if (prefix.endsWith(':')||suffix.startsWith(':')||(!m[4]&&!m[1]&&/^\s*(?:点|时|天|人|月|号|分|小时)/.test(suffix))) continue;
      const interval=prefix.match(/(?:[-–~至到])\s*$/);
      if(interval && budgets[budgets.length-1]?.evidence===clause.trim()) {budgets.at(-1).unclear=true;continue;}
      const currencyWord=(m[4]||m[1]||'').toUpperCase();
      const unit=/每人|人均|一人|个人预算/.test(clause)?'person':/我们|全团|全家|两个人|总预算|合计|一起|同行/.test(clause)?'group':company&&company!=='独自'?'unknown':'person';
      budgets.push({amount:Number(m[2].replaceAll(',',''))*(m[3]==='万'?10000:m[3]==='千'?1000:1),period,unit,
        currency:/^(JPY|日元|円)$/.test(currencyWord)?'JPY':/CNY|RMB|人民币/.test(currencyWord)?'CNY':'unknown',
        evidence:clause.trim(),unclear:/不是|或|二选一/.test(clause)});
    }
  }
  const omitted=text.match(/(?:不含|不计入|不包括)\s*([^，,。；;！？]+)/)?.[1]?.trim();
  if(omitted && budgets.length===1) {
    budgets[0].omitted=omitted;
    budgets[0].evidence=text.trim();
  }
  return budgets;
}
function readIntent(raw, tags=[], model=null, city='', party=null) {
  const text=String(raw||'').trim(), normalized=text.normalize('NFKC');
  const company=/小孩|儿童|孩子|亲子|带娃|宝宝/.test(normalized) ? '带孩子' : /老人|长辈|父母|妈妈|爸爸/.test(normalized) ? '和长辈' : /朋友/.test(normalized) ? '和朋友' : /独自|一个人/.test(normalized) ? '独自' : '';
  const count=normalized.match(/(?:一共|共|我们|同行|^|[，,。；])\s*([2-9]|[1-3]\d|40|两|二|三|四|五|六|七|八|九|十)\s*(?:个)?人/)?.[1];
  const namedCount={两:2,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
  const partySize=count?Number(count)||namedCount[count]:(party ?? (company&&company!=='独自'?null:1));
  const wishes=intentPreferences(text,tags,model,cityPlaces(city));
  const pace=/慢|松弛|不赶|少走|走不动|不爱爬坡|轻松|不想赶路|少赶路|脚疼|膝盖/.test(normalized) || company==='和长辈'?'慢一点':/紧凑|多安排|多逛/.test(normalized)?'多走走':'';
  const cost=/省一点|节省|省钱|低预算|免费|少花|免门票|不.*花钱/.test(normalized)?'节省':/预算宽松|值得就|贵一点|花一点/.test(normalized)?'灵活':'';
  const budgets=readBudgets(normalized,company);
  const direct=normalized.replace(/(?:如果|假如|要是|万一)[^。！？；;\n]*/g,'');
  return {...wishes,text,unsure:/网红(?:景点|打卡地|地点)/.test(direct)?'地点库没有可核验的「网红景点」分类。可以指明要避开的地点或类型。':'',
    afternoonFree:/下午.{0,8}(?:不想安排|不安排|留空|空下来|什么都不想|不要安排)/.test(direct),
    pace,cost,budgets,company,partySize,model:wishes.matches.some(m=>m.by==='model'),
    scope:/今天|此刻|现在|这会儿|这一段/.test(normalized)?'temporary':/一直|一向|平时|长期/.test(normalized)?'ongoing':'travel',
    restrictions:{lowWalking: pace==='慢一点'||company==='和长辈',indoors:!wishes.excluded.includes('室内')&&wishes.tags.includes('室内')}};
}
function ambiguousBudget(b,pref) {
  return b.unclear || !['JPY','CNY'].includes(b.currency) || b.period==='unknown' || b.unit==='unknown' || (b.unit==='group'&&!pref.partySize);
}
function unresolvedBudget(b,pref) {
  return ambiguousBudget(b,pref) || b.currency!=='JPY';
}
function budgetAllows(pref, item, day, total) {
  // A verified zero-cost activity cannot increase an existing overage.
  if(item===0) return true;
  return (pref.budgets||[]).every(b=>{
    if(unresolvedBudget(b,pref)) return item===0;
    const amount = b.period==='stop' ? item : b.period==='day' ? day : total;
    return amount*(b.unit==='group'?pref.partySize:1)<=b.amount;
  });
}
