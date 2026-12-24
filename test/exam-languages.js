// The exam in the other 14 UI languages: node test/exam-languages.js. The same six facts in each, and the answer must
// name the fact in that language, so a right answer in English is a miss wherever the words differ.
// Hits the live engine, so it is not part of `npm test`. ONLY=fr,ja runs some languages. Paced 3.2s apart like
// test/exam.js: all 84 questions take about five minutes. Exit code 1 on any miss.
const E = require("../docs/engine.js");
// Per language: capital of Japan, largest ocean, largest organ of the human body, the gas plants absorb,
// the year World War II ended, how many bones an adult has.
const Q = {
  fr: [["quelle est la capitale du Japon ?", /Tokyo/i], ["quel est le plus grand océan du monde ?", /Pacifique/i], ["quel est le plus grand organe du corps humain ?", /peau/i], ["quel gaz les plantes absorbent-elles pour la photosynthèse ?", /dioxyde de carbone|gaz carbonique/i], ["en quelle année la Seconde Guerre mondiale s'est-elle terminée ?", /1945/], ["combien d'os compte le corps humain adulte ?", /206/]],
  es: [["¿cuál es la capital de Japón?", /Tokio/i], ["¿cuál es el océano más grande del mundo?", /Pacífico/i], ["¿cuál es el órgano más grande del cuerpo humano?", /piel/i], ["¿qué gas absorben las plantas para la fotosíntesis?", /dióxido de carbono/i], ["¿en qué año terminó la Segunda Guerra Mundial?", /1945/], ["¿cuántos huesos tiene el cuerpo humano adulto?", /206/]],
  zh: [["日本的首都是哪里？", /东京/], ["世界上最大的海洋是什么？", /太平洋/], ["人体最大的器官是什么？", /皮肤/], ["植物进行光合作用时吸收什么气体？", /二氧化碳/], ["第二次世界大战在哪一年结束？", /1945/], ["成年人的身体有多少块骨头？", /206/]],
  pa: [["ਜਪਾਨ ਦੀ ਰਾਜਧਾਨੀ ਕੀ ਹੈ?", /ਟੋਕੀਓ|ਟੋਕਿਓ|ਟੋਕਯੋ/], ["ਦੁਨੀਆ ਦਾ ਸਭ ਤੋਂ ਵੱਡਾ ਮਹਾਂਸਾਗਰ ਕਿਹੜਾ ਹੈ?", /ਪ੍ਰਸ਼ਾਂਤ|ਸ਼ਾਂਤ|ਪੈਸੀਫਿਕ|ਪੈਸਿਫਿਕ/], ["ਮਨੁੱਖੀ ਸਰੀਰ ਦਾ ਸਭ ਤੋਂ ਵੱਡਾ ਅੰਗ ਕਿਹੜਾ ਹੈ?", /ਚਮੜੀ|ਤਵਚਾ/], ["ਪੌਦੇ ਪ੍ਰਕਾਸ਼ ਸੰਸ਼ਲੇਸ਼ਣ ਲਈ ਕਿਹੜੀ ਗੈਸ ਲੈਂਦੇ ਹਨ?", /ਕਾਰਬਨ/], ["ਦੂਜਾ ਵਿਸ਼ਵ ਯੁੱਧ ਕਿਸ ਸਾਲ ਖਤਮ ਹੋਇਆ?", /1945|੧੯੪੫/], ["ਬਾਲਗ ਮਨੁੱਖੀ ਸਰੀਰ ਵਿੱਚ ਕਿੰਨੀਆਂ ਹੱਡੀਆਂ ਹੁੰਦੀਆਂ ਹਨ?", /206|੨੦੬/]],
  de: [["was ist die Hauptstadt von Japan?", /Tokio|Tokyo/i], ["was ist der größte Ozean der Welt?", /Pazifi|Stille[rn]? Ozean/i], ["was ist das größte Organ des menschlichen Körpers?", /Haut/], ["welches Gas nehmen Pflanzen bei der Photosynthese auf?", /Kohlen(stoff)?dioxid/i], ["in welchem Jahr endete der Zweite Weltkrieg?", /1945/], ["wie viele Knochen hat ein erwachsener Mensch?", /206/]],
  pt: [["qual é a capital do Japão?", /Tóquio/i], ["qual é o maior oceano do mundo?", /Pacífico/i], ["qual é o maior órgão do corpo humano?", /pele/i], ["que gás as plantas absorvem na fotossíntese?", /dióxido de carbono|gás carbônico/i], ["em que ano terminou a Segunda Guerra Mundial?", /1945/], ["quantos ossos tem o corpo humano adulto?", /206/]],
  hi: [["जापान की राजधानी क्या है?", /टोक्यो|टोकियो/], ["दुनिया का सबसे बड़ा महासागर कौन सा है?", /प्रशांत|प्रशान्त/], ["मानव शरीर का सबसे बड़ा अंग कौन सा है?", /त्वचा/], ["पौधे प्रकाश संश्लेषण के लिए कौन सी गैस लेते हैं?", /कार्बन/], ["द्वितीय विश्व युद्ध किस वर्ष समाप्त हुआ?", /1945|१९४५/], ["वयस्क मानव शरीर में कितनी हड्डियाँ होती हैं?", /206|२०६/]],
  ja: [["日本の首都はどこですか？", /東京/], ["世界で一番大きい海はどこですか？", /太平洋/], ["人体で最も大きい臓器は何ですか？", /皮膚/], ["植物が光合成で吸収する気体は何ですか？", /二酸化炭素/], ["第二次世界大戦は何年に終わりましたか？", /1945/], ["成人の体には骨がいくつありますか？", /206/]],
  it: [["qual è la capitale del Giappone?", /Tokyo|Tokio/i], ["qual è l'oceano più grande del mondo?", /Pacifico/i], ["qual è l'organo più grande del corpo umano?", /pelle|cute/i], ["quale gas assorbono le piante per la fotosintesi?", /anidride carbonica|diossido di carbonio|biossido di carbonio/i], ["in che anno è finita la seconda guerra mondiale?", /1945/], ["quante ossa ha il corpo umano adulto?", /206/]],
  ko: [["일본의 수도는 어디인가요?", /도쿄|동경/], ["세계에서 가장 큰 바다는 무엇인가요?", /태평양/], ["인체에서 가장 큰 기관은 무엇인가요?", /피부/], ["식물이 광합성을 할 때 흡수하는 기체는 무엇인가요?", /이산화\s?탄소/], ["제2차 세계 대전은 몇 년에 끝났나요?", /1945/], ["성인의 몸에는 뼈가 몇 개 있나요?", /206/]],
  ru: [["какая столица Японии?", /Токио/i], ["какой самый большой океан в мире?", /Тихий|Тихого|Тихом/i], ["какой самый большой орган человеческого тела?", /кож/i], ["какой газ растения поглощают при фотосинтезе?", /углекислый|углекислого|диоксид углерода/i], ["в каком году закончилась Вторая мировая война?", /1945/], ["сколько костей у взрослого человека?", /206/]],
  nl: [["wat is de hoofdstad van Japan?", /Tokio|Tokyo/i], ["wat is de grootste oceaan ter wereld?", /Grote Oceaan|Stille Oceaan|Pacifische/i], ["wat is het grootste orgaan van het menselijk lichaam?", /huid/i], ["welk gas nemen planten op bij fotosynthese?", /koolstofdioxide|kooldioxide|koolzuurgas/i], ["in welk jaar eindigde de Tweede Wereldoorlog?", /1945/], ["hoeveel botten heeft een volwassen mens?", /206/]],
  tr: [["Japonya'nın başkenti neresidir?", /Tokyo/i], ["dünyanın en büyük okyanusu hangisidir?", /Pasifik|Büyük Okyanus/i], ["insan vücudunun en büyük organı nedir?", /deri|cilt/i], ["bitkiler fotosentezde hangi gazı alır?", /karbon\s?dioksit/i], ["İkinci Dünya Savaşı hangi yıl bitti?", /1945/], ["yetişkin bir insanda kaç kemik vardır?", /206/]],
  pl: [["jaka jest stolica Japonii?", /Toki[oa]/i], ["jaki jest największy ocean na świecie?", /Spokojn|Pacyfi/i], ["jaki jest największy organ ludzkiego ciała?", /skór/i], ["jaki gaz rośliny pochłaniają podczas fotosyntezy?", /dwutlen/i], ["w którym roku zakończyła się II wojna światowa?", /1945/], ["ile kości ma dorosły człowiek?", /206/]],
};
(async () => {
  const only = process.env.ONLY ? process.env.ONLY.split(",") : Object.keys(Q);
  const bad = only.filter((l) => !Q[l]);
  if (bad.length) { console.error(`no exam for: ${bad.join(", ")}`); process.exit(1); }
  const score = [];
  let missed = 0;
  for (const lng of only) {
    let pass = 0;
    for (const [q, re] of Q[lng]) {
      await new Promise((ok) => setTimeout(ok, 3200));
      let r; try { r = await E.answer(q, { ifUnset: "yes" }); } catch (e) { r = { kind: "throw" }; }
      // The body only: a title can be the question itself, which must not pass.
      const text = String(r.body ?? ""), ok = re.test(text);
      ok ? pass++ : missed++;
      console.log(`${ok ? "PASS" : "FAIL"} | ${lng} | ${q} => ${r.kind} | ${r.src || ""} | ${text.slice(0, 120).replace(/\n/g, " ")}`);
    }
    score.push(`${lng} ${pass}/${Q[lng].length}`);
  }
  console.log(`\n${score.join(", ")}`);
  process.exit(missed ? 1 : 0);
})();
