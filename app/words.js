// Local bilingual material written for LeafStudy. Each pattern has compatible slots.
export const words=[];
function group(language, data, patterns){
 for(const line of data.trim().split('\n')){
 const [term,pron,meaning,slot=meaning]=line.split('|');
 words.push({term,pron,meaning,language,examples:patterns.map(([a,b])=>[a.replace('{}',term),b.replace('{}',slot)])});
 }}
group('EN',`water||nước
coffee||cà phê
tea||trà
milk||sữa
orange juice||nước cam`,[['Could I have some {}, please?','Cho tôi xin một ít {} được không?'],['We still have some {}.','Chúng ta vẫn còn một ít {}.']]);
group('EN',`book||sách|quyển sách
ticket||vé|chiếc vé
notebook||vở|quyển vở
dictionary||từ điển|quyển từ điển
key||chìa khóa|chiếc chìa khóa
umbrella||ô|chiếc ô
backpack||ba lô|chiếc ba lô
passport||hộ chiếu|quyển hộ chiếu`,[['Where is my {}?','{} của tôi đâu rồi?'],['I found my {}.','Tôi đã tìm thấy {} của mình.']]);
group('EN',`book a table||đặt bàn
take a break||nghỉ giải lao
ask a question||đặt một câu hỏi
make a reservation||đặt chỗ trước
learn English||học tiếng Anh
practice||luyện tập
read aloud||đọc thành tiếng
take notes||ghi chú
review||ôn tập
look it up||tra cứu điều đó`,[['I need to {}.','Tôi cần {}.'],['Shall we {} now?','Bây giờ chúng ta {} nhé?']]);
group('EN',`book||đặt trước`,[['Can I {} a table for two?','Tôi có thể đặt bàn cho hai người được không?'],['Please {} a room for me.','Vui lòng đặt giúp tôi một phòng.']]);
group('ZH',`水|shuǐ|nước
茶|chá|trà
牛奶|niúnǎi|sữa
咖啡|kāfēi|cà phê
果汁|guǒzhī|nước ép trái cây`,[['我想喝{}。','Tôi muốn uống {}.'],['你喝{}吗？','Bạn có uống {} không?']]);
group('ZH',`书|shū|sách
词典|cídiǎn|từ điển
手机|shǒujī|điện thoại di động
钥匙|yàoshi|chìa khóa
护照|hùzhào|hộ chiếu
雨伞|yǔsǎn|ô
书包|shūbāo|cặp sách
笔记本|bǐjìběn|sổ tay`,[['我的{}在哪里？','{} của tôi ở đâu?'],['这是我的{}。','Đây là {} của tôi.']]);
group('ZH',`学习|xuéxí|học
复习|fùxí|ôn tập
练习|liànxí|luyện tập
休息|xiūxi|nghỉ ngơi
看书|kàn shū|đọc sách
记笔记|jì bǐjì|ghi chú
学中文|xué Zhōngwén|học tiếng Trung`,[['我们一起{}吧。','Chúng ta cùng {} nhé.'],['我想先{}。','Tôi muốn {} trước.']]);
group('ZH',`方便|fāngbiàn|thuận tiện`,[['你现在{}吗？','Bây giờ bạn có tiện không?'],['坐地铁很{}。','Đi tàu điện ngầm rất thuận tiện.']]);
