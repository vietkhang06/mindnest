const basic = new Set(`a an the i i'm me my mine we our ours they their them he she it his her its you your yours this that those these there here am is are was were be been being do does did don't have has had can could will would shall should may might must not no yes and or but as at in on of off for to from with by about up down out over into some any very so more most much many how what when where who why which if than then now today tomorrow yesterday one two three four five first last good bad big small new old hot cold easy like want need get got go goes went come came make made see saw say said know take took give find found read write eat drink help play work live look please thank thanks hello hi bye day morning night time home school house mother father friend boy girl man woman child food water milk tea book pen car bus cat dog red blue green happy table room name again together every all after before just only also still each well morning afternoon learn english chinese 我 你 他 她 它 我们 你们 他们 她们 这 那 这个 那个 的 地 得 了 吗 呢 吧 啊 和 是 有 在 不 没 没有 很 太 都 也 就 还 一 二 三 四 五 六 七 八 九 十 个 本 人 家 好 大 小 上 下 中 里 来 去 吃 喝 水 茶 书 看 听 说 想 要 会 能 可以 今天 明天 昨天 早上 上午 下午 现在 什么 谁 哪 哪儿 哪里 怎么 谢谢 你好 我的 你的 他的 她的 它的 我们的 你们的 他们的 这是 那是 好的 再见 学生 老师 学校 朋友 爸爸 妈妈 喜欢 一起 请 我想`.toLowerCase().split(/\s+/));
export function tokens(text){
 const locale=/\p{Script=Han}/u.test(text)?'zh':'en';
 return [...new Intl.Segmenter(locale,{granularity:'word'}).segment(text)]
  .filter(t=>t.isWordLike&&/\p{L}/u.test(t.segment)).map(t=>t.segment);
}
export function difficult(text,known=[]){
 const easy=new Set([...basic,...known.map(t=>t.toLowerCase())]);
 const seen=new Set();
 return tokens(text).filter(term=>{const key=term.toLowerCase();if(easy.has(key)||seen.has(key))return false;seen.add(key);return true});
}
export function dailyName(date=new Date()){
 const pad=n=>String(n).padStart(2,'0');
 return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate());
}
export function memoizeRequest(load){
 const values=new Map(),pending=new Map();
 return (key,...args)=>{
  if(values.has(key))return Promise.resolve(values.get(key));
  if(pending.has(key))return pending.get(key);
  const work=Promise.resolve().then(()=>load(key,...args)).then(result=>{
   if(result!==undefined)values.set(key,result);
   return result;
  }).finally(()=>pending.delete(key));
  pending.set(key,work);return work;
 };
}
