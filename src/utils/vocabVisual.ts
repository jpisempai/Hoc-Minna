export type VocabPosKind =
  | 'verb'
  | 'adj-i'
  | 'adj-na'
  | 'affix'
  | 'phrase'
  | 'adverb'
  | 'noun';

export interface VocabPosInfo {
  kind: VocabPosKind;
  label: string;
}

export type ConcreteIconKey =
  | 'book'
  | 'notebook'
  | 'pen'
  | 'bag'
  | 'umbrella'
  | 'watch'
  | 'phone'
  | 'laptop'
  | 'camera'
  | 'tv'
  | 'car'
  | 'train'
  | 'plane'
  | 'bike'
  | 'ship'
  | 'bus'
  | 'home'
  | 'building'
  | 'school'
  | 'hospital'
  | 'bank'
  | 'store'
  | 'coffee'
  | 'utensils'
  | 'apple'
  | 'beer'
  | 'cake'
  | 'water'
  | 'fish'
  | 'egg'
  | 'sun'
  | 'cloud'
  | 'rain'
  | 'snow'
  | 'wind'
  | 'moon'
  | 'mountain'
  | 'tree'
  | 'flower'
  | 'shirt'
  | 'glasses'
  | 'key'
  | 'wallet'
  | 'mail'
  | 'gift'
  | 'music'
  | 'film'
  | 'map'
  | 'clock'
  | 'calendar'
  | 'heart'
  | 'bed'
  | 'lamp'
  | 'chair'
  | 'door'
  | 'bath'
  | 'scissors'
  | 'pill'
  | 'thermometer'
  | 'cat'
  | 'dog'
  | 'bird'
  | 'person'
  | 'users'
  | 'plane-takeoff'
  | 'ticket'
  | 'coin'
  | 'compass'
  | 'globe';

export interface ConcreteVisualInfo {
  icon: ConcreteIconKey;
  theme: 'sky' | 'amber' | 'emerald' | 'rose' | 'indigo' | 'stone';
  categoryLabel: string;
}

const KNOWN_NON_ADJ_I = new Set([
  'わたし', 'あなた', 'せんせい', 'がくせい', 'かいしゃいん', 'しゃいん', 'ぎんこういん',
  'いしゃ', 'けんきゅうしゃ', 'エンジニア', 'とけい', 'かさ', 'めいし', 'じだい', 'せかい',
  'しあい', 'りょこう', 'きょうし', 'だいがく', 'びょういん', 'かいしゃ', 'まちがい',
  'お祝い', 'おいわい', 'てつだい', 'おもいで', 'はい', 'いいえ', 'おねがい', 'きゅうけい',
  'よてい', 'あんない', 'しょうかい', 'ちゅうい', 'さんせい', 'はんたい', 'けいけん',
  'せつめい', 'しつれい', 'れい', 'かい', 'がい', 'さい', 'たい', 'まい', 'らい', 'だい',
  'えい', 'けい', 'せい', 'てい', 'ねい', 'へい', 'めい', 'れい', 'あい', 'かいもの',
  'さしみ', 'あめ', 'こえ', 'え', 'いえ', 'うみ', 'そら', 'やま', 'かわ', 'いけ',
  'みずうみ', 'にわ', 'まど', 'くに', 'えき', 'みち', 'はし', 'かみ', 'みみ', 'め', 'て',
  'あし', 'くち', 'は', 'からだ', 'あたま', 'おなか', 'のど', 'かぜ', 'けが', 'びょうき',
  'きもち', 'あじ', 'におい', 'おと', 'ひかり', 'いろ', 'かたち', 'こたえ', 'おもい',
  'ねがい', 'ゆめ', 'いのり', 'やくそく', 'ひ', 'つき', 'とし', 'じ', 'よる', 'あさ',
  'ひる', 'ばん', 'きょう', 'あした', 'きのう', 'あさって', 'おととい', 'おととし',
  'らいしゅう', 'せんしゅう', 'こんしゅう', 'まいしゅう', 'まいにち', 'まいあさ', 'まいばん',
  'しゅうまつ', 'きせつ', 'はる', 'なつ', 'あき', 'ふゆ', 'てんき', 'あらし', 'かみなり',
  'ゆき', 'くもり', 'はれ', 'あつい', 'ひさしぶり', 'おやすみ', 'かいぎ', 'こくさい',
  'ぶかい', 'きょうだい', 'しまい', 'りょうしん', 'かぞく', 'ちち', 'はは', 'あに', 'あね',
  'おとうと', 'いもうと', 'おっと', 'つま', 'こども', 'むすこ', 'むすめ', 'まご', 'おじ',
  'おば', 'いとこ', 'ともだち', 'こいびと', 'きゃく', 'おきゃくさん', 'てんいん', 'うんてんしゅ',
  'けいさつ', 'しょうぼうし', 'かがくしゃ', 'さっか', 'かしゅ', 'はいゆう', 'せんしゅ',
  'しゅしょう', 'だいとうりょう', 'しちょう', 'おう', 'じょおう', 'やさい', 'くだもの',
  'にく', 'さかな', 'たまご', 'ぎゅうにゅう', 'みず', 'おちゃ', 'こうちゃ', 'こめ', 'ごはん',
  'そば', 'うどん', 'すし', 'てんぷら', 'さけ', 'ビール', 'ワイン', 'ぱん', 'しお', 'さとう',
  'しょうゆ', 'みそ', 'あぶら', 'おかし', 'れいぞうこ', 'すいはんき', 'でんしレンジ',
  'そうじき', 'せんたくき', 'エアコン', 'テレビ', 'ラジオ', 'パソコン', 'けいたい',
  'でんわ', 'カメラ', 'ビデオ', 'プリンター', 'コピーき', 'くるま', 'じどうしゃ',
  'でんしゃ', 'ちかてつ', 'しんかんせん', 'バス', 'タクシー', 'ひこうき', 'ふね',
  'じてんしゃ', 'オートバイ', 'バイク', 'ぼうし', 'くつ', 'くつした', 'ふく', 'ようふく',
  'きもの', 'コート', 'セーター', 'スーツ', 'ズボン', 'スカート', 'シャツ', 'ネクタイ',
  'てぶくろ', 'マフラー', 'ゆびわ', 'とけい', 'めがね', 'かばん', 'さいふ', 'かぎ',
  'てがみ', 'はがき', 'きって', 'ふうとう', 'にもつ', 'プレゼント', 'おみやげ', 'しゃしん',
  'えいが', 'おんがく', 'うた', 'ダンス', 'ピアノ', 'ギター', 'スポーツ', 'やきゅう',
  'サッカー', 'テニス', 'すいえい', 'スキー', 'りょうり', 'どくしょ', 'つり', 'ハイキング',
  'さんぽ', 'かいだん', 'エレベーター', 'エスカレーター', 'じどうはんばいき', 'ごみばこ',
  'けいさつしょ', 'たいしかん', 'くうこう', 'みなと', 'どうぶつえん', 'びじゅつかん',
  'はくぶつかん', 'としょかん', 'ゆうびんきょく', 'たいいくかん', 'えいがかん',
  'レストラン', 'きっさてん', 'スーパー', 'デパート', 'コンビニ', 'パンや', 'はなや',
  'ほんや', 'くすりや', 'にくや', 'やおや', 'さかなや', 'ぎんこう', 'びよういん',
  'ところ', 'ばしょ', 'いえ', 'うち', 'へや', 'だいどころ', 'おふろ', 'トイレ', 'げんかん',
  'ろうか', 'べらんだ', 'やね', 'かべ', 'ゆか', 'てんじょう', 'いす', 'つくえ', 'テーブル',
  'ベッド', 'ふとん', 'まくら', 'たんす', 'ほんだな', 'ソファ', 'でんき', 'でんとう',
  'ガス', 'すいどう', 'かぎ', 'ドア', 'まど', 'カーテン', 'かがみ', 'おさら', 'はし',
  'スプーン', 'フォーク', 'ナイフ', 'コップ', 'ちゃわん', 'なべ', 'フライパン', 'タオル',
  'せっけん', 'シャンプー', 'はブラシ', 'はみがき', 'くし', 'ちず', 'じしょ', 'ざっし',
  'しんぶん', 'ほん', 'ノート', 'てちょう', 'えんぴつ', 'ボールペン', 'ペン', 'けしゴム',
  'はさみ', 'のり', 'テープ', 'カレンダー', 'チケット', 'きっぷ', 'パスポート', 'おかね',
  'おさつ', 'こぜに', 'クレジットカード', 'レシート', 'おつり', 'ねだん', 'さいず',
  'ちか', 'いっかい', 'にかい', 'さんがい', 'なんがい', 'おくじょう', 'いりぐち', 'でぐち',
  'ひじょうぐち', 'うけつけ', 'ロビー', 'こうじょう', 'じむしょ', 'きょうしつ', 'かいぎしつ',
  'しょくどう', 'りょう', 'ホテル', 'りょかん', 'おてら', 'じんじゃ', 'きょうかい', 'しろ',
  'こうえん', 'うし', 'うま', 'とり', 'いぬ', 'ねこ', 'ねずみ', 'うさぎ', 'さる', 'くま',
  'きつね', 'たぬき', 'しか', 'ぶた', 'ひつじ', 'ぞう', 'らいおん', 'とら', 'むし',
  'はち', 'ちょう', 'あり', 'か', 'はえ', 'くも', 'さくら', 'うめ', 'まつ', 'たけ',
  'ばら', 'きく', 'チューリップ', 'はな', 'くさ', 'き', 'は', 'えだ', 'ね', 'たね',
]);

const ADVERB_OR_QUESTION_HINTS = new Set([
  'とても', 'あまり', 'ぜんぜん', 'すこし', 'ちょっと', 'たくさん', 'だいたい', 'ほんとうに',
  'たいてい', 'いつも', 'ときどき', 'よく', 'もう', 'まだ', 'これから', 'いま', 'すぐ',
  'ゆっくり', 'はやい', 'すぐ', 'たぶん', 'きっと', 'ぜったい', 'もちろん', 'ぜひ',
  'いっしょに', 'ひとりで', 'まっすぐ', 'どんどん', 'だんだん', 'やっと', 'やっぱり',
  'ちょうど', 'とくに', 'まず', 'それから', 'そして', 'しかし', 'でも', 'だから', 'それで',
  'けれども', 'それとも', 'または', 'あるいは', 'もし', 'いくら', 'いくつ', 'いつ', 'どこ',
  'だれ', 'どなた', 'なに', 'なん', 'どれ', 'どの', 'どう', 'どうして', 'なぜ', 'どんな',
  'どのくらい', 'どのぐらい', 'どちら', 'どっち', 'なかなか', 'すっかり', 'しっかり',
  'きちんと', 'ちゃんと', 'もっと', 'ずっと', 'いちばん', 'べつに', 'さいきん', 'さっき',
  'たったいま', 'もうすぐ', 'いつでも', 'どこでも', 'だれでも', 'なんでも', 'いろいろ',
]);

const KNOWN_ADJ_I_EXACT = new Set([
  'いい', 'よい', 'わるい', 'おおきい', 'ちいさい', 'あたらしい', 'ふるい', 'たかい', 'やすい',
  'ひくい', 'ながい', 'みじかい', 'ひろい', 'せまい', 'おもい', 'かるい', 'あつい', 'さむい',
  'すずしい', 'あたたかい', 'つめたい', 'おおい', 'すくない', 'はやい', 'おそい', 'ちかい',
  'とおい', 'あかるい', 'くらい', 'つよい', 'よわい', 'うすい', 'あつい', 'ふとい', 'ほそい',
  'まるい', 'しかくい', 'おいしい', 'まずい', 'あまい', 'からい', 'すっぱい', 'にがい', 'しょっぱい',
  'うまい', 'おもしろい', 'つまらない', 'たのしい', 'かなしい', 'うれしい', 'さびしい', 'こわい',
  'やさしい', 'きびしい', 'むずかしい', 'やさしい', 'いそがしい', 'うるさい', 'ねむい', 'いたい',
  'かゆい', 'だるい', 'つらい', 'くるしい', 'ほしい', 'きたない', 'うつくしい', 'かわいい',
  'かっこいい', 'すごい', 'すばらしい', 'ひどい', 'まずい', 'あぶない', 'めずらしい', 'うらやましい',
  'はずかしい', 'おかしい', 'ただしい', 'まちがいない', 'くわしい', 'あおい', 'あかい', 'しろい',
  'くろい', 'きいろい', 'ちゃいろい', 'わかい', 'えらい', 'かしこい', 'うるさい', '眠い',
  'もったいない', 'しかたない', 'すくない', '多い', '少ない', 'ない', 'ちがいない', 'やわらかい',
  'かたい', 'ふかい', 'あさい', 'うるさい', 'くさい', 'おさない', 'あやしい', 'くやしい',
]);

const KNOWN_NA_ADJ_EXACT = new Set([
  'すき', 'きらい', 'じょうず', 'へた', 'とくい', 'にがて', 'だいじょうぶ', 'ひつよう',
  'たいへん', 'べんり', 'ふべん', 'かんたん', 'ふくざつ', 'しんせつ', 'ていねい', 'まじめ',
  'しずか', 'にぎやか', 'きれい', 'ゆうめい', 'げんき', 'ひま', 'ハンサム', 'すてき',
  'しんぱい', 'あんしん', 'あんぜん', 'きけん', 'じゆう', 'とくべつ', 'だいすき', 'だいきらい',
  'ざんねん', 'ふしぎ', 'じょうぶ', 'へいき', 'むだ', 'むり', 'ねっしん', 'えらい',
]);

function normalizeHeadword(jp: string): string {
  return jp
    .replace(/\[.*?\]/g, '')
    .replace(/（.*?）/g, '')
    .replace(/\(.*?\)/g, '')
    .trim();
}

export function classifyVocabType(
  jp: string,
  kanji: string,
  vi: string,
  note: string
): VocabPosInfo {
  const raw = jp.trim();
  const base = normalizeHeadword(raw);
  const viLower = vi.toLowerCase();
  const noteLower = note.toLowerCase();

  // Affixes / counters
  if (
    raw.startsWith('～') ||
    raw.startsWith('~') ||
    raw.endsWith('～') ||
    raw.endsWith('~') ||
    viLower.startsWith('hậu tố') ||
    viLower.startsWith('tiền tố') ||
    viLower.startsWith('cách đếm') ||
    viLower.includes('đếm ')
  ) {
    return { kind: 'affix', label: 'Hậu tố / Lượng từ' };
  }

  // Greetings & expressions
  if (
    viLower.startsWith('xin chào') ||
    viLower.startsWith('chào ') ||
    viLower.startsWith('cảm ơn') ||
    viLower.startsWith('tạm biệt') ||
    viLower.startsWith('xin lỗi') ||
    viLower.startsWith('rất vui') ||
    viLower.startsWith('mời ') ||
    viLower.startsWith('chúc ') ||
    viLower.includes('câu chào') ||
    viLower.includes('lời chúc') ||
    raw.includes('おねがいします') ||
    raw.includes('ございます') ||
    raw.includes('いらっしゃい') ||
    raw.includes('いただきます') ||
    raw.includes('ごちそうさま') ||
    raw.includes('おつかれさま') ||
    raw.includes('しつれいします') ||
    raw.includes('しつれいですが') ||
    raw.includes('すみません') ||
    raw.includes('はじめまして')
  ) {
    return { kind: 'phrase', label: 'Giao tiếp / Mẫu câu' };
  }

  // Explicit [な] adjective
  if (
    raw.includes('[な]') ||
    raw.includes('［な］') ||
    raw.includes('(な)') ||
    raw.includes('（な）') ||
    KNOWN_NA_ADJ_EXACT.has(base)
  ) {
    return { kind: 'adj-na', label: 'Tính từ な' };
  }

  // Verbs (masu-form)
  if (
    base.endsWith('ます') ||
    base.endsWith('ません') ||
    base.endsWith('ましょう') ||
    noteLower.includes('động từ')
  ) {
    if (/\bnhóm\s*(3|iii)\b/i.test(noteLower)) {
      return { kind: 'verb', label: 'Động từ nhóm 3' };
    }
    if (/\bnhóm\s*(2|ii)\b/i.test(noteLower)) {
      return { kind: 'verb', label: 'Động từ nhóm 2' };
    }
    if (/\bnhóm\s*(1|i)\b/i.test(noteLower)) {
      return { kind: 'verb', label: 'Động từ nhóm 1' };
    }
    return { kind: 'verb', label: 'Động từ' };
  }

  // い-Adjectives
  if (
    KNOWN_ADJ_I_EXACT.has(base) ||
    KNOWN_ADJ_I_EXACT.has(kanji.trim()) ||
    (base.length >= 2 &&
      (base.endsWith('しい') || base.endsWith('くい') || base.endsWith('ない') || base.endsWith('たい') || base.endsWith('やすい') || base.endsWith('にくい')) &&
      !KNOWN_NON_ADJ_I.has(base))
  ) {
    return { kind: 'adj-i', label: 'Tính từ い' };
  }

  // Adverbs / question words / conjunctions
  if (ADVERB_OR_QUESTION_HINTS.has(base)) {
    return { kind: 'adverb', label: 'Phó từ / Từ nối' };
  }

  // Whole short sentence / phrase with punctuation or space
  if (raw.includes('。') || raw.includes('？') || (base.includes(' ') && base.length > 8)) {
    return { kind: 'phrase', label: 'Giao tiếp / Mẫu câu' };
  }

  return { kind: 'noun', label: 'Danh từ' };
}

// Curated concrete-only vocabulary visuals (never forced onto abstract terms!)
const CONCRETE_MAP: Record<string, ConcreteVisualInfo> = {
  // Study & stationery
  'ほん': { icon: 'book', theme: 'indigo', categoryLabel: 'Sách vở' },
  'じしょ': { icon: 'book', theme: 'indigo', categoryLabel: 'Sách vở' },
  'ざっし': { icon: 'book', theme: 'amber', categoryLabel: 'Ấn phẩm' },
  'しんぶん': { icon: 'book', theme: 'stone', categoryLabel: 'Ấn phẩm' },
  'ノート': { icon: 'notebook', theme: 'indigo', categoryLabel: 'Học tập' },
  'てちょう': { icon: 'notebook', theme: 'indigo', categoryLabel: 'Học tập' },
  'えんぴつ': { icon: 'pen', theme: 'amber', categoryLabel: 'Văn phòng phẩm' },
  'ボールペン': { icon: 'pen', theme: 'indigo', categoryLabel: 'Văn phòng phẩm' },
  'ペン': { icon: 'pen', theme: 'indigo', categoryLabel: 'Văn phòng phẩm' },
  'はさみ': { icon: 'scissors', theme: 'stone', categoryLabel: 'Dụng cụ' },
  'ちず': { icon: 'map', theme: 'emerald', categoryLabel: 'Đồ dùng' },
  'カレンダー': { icon: 'calendar', theme: 'rose', categoryLabel: 'Thời gian' },
  'てがみ': { icon: 'mail', theme: 'sky', categoryLabel: 'Thư từ' },
  'はがき': { icon: 'mail', theme: 'amber', categoryLabel: 'Thư từ' },
  'きって': { icon: 'mail', theme: 'rose', categoryLabel: 'Bưu điện' },

  // Personal items & clothes
  'かばん': { icon: 'bag', theme: 'amber', categoryLabel: 'Đồ cá nhân' },
  'かさ': { icon: 'umbrella', theme: 'sky', categoryLabel: 'Đồ cá nhân' },
  'とけい': { icon: 'watch', theme: 'stone', categoryLabel: 'Thời gian' },
  'うでどけい': { icon: 'watch', theme: 'stone', categoryLabel: 'Thời gian' },
  'めがね': { icon: 'glasses', theme: 'indigo', categoryLabel: 'Đồ cá nhân' },
  'かぎ': { icon: 'key', theme: 'amber', categoryLabel: 'Đồ cá nhân' },
  'さいふ': { icon: 'wallet', theme: 'amber', categoryLabel: 'Đồ cá nhân' },
  'おかね': { icon: 'coin', theme: 'amber', categoryLabel: 'Tiền bạc' },
  'プレゼント': { icon: 'gift', theme: 'rose', categoryLabel: 'Quà tặng' },
  'おみやげ': { icon: 'gift', theme: 'rose', categoryLabel: 'Quà tặng' },
  'ふく': { icon: 'shirt', theme: 'indigo', categoryLabel: 'Trang phục' },
  'ようふく': { icon: 'shirt', theme: 'indigo', categoryLabel: 'Trang phục' },
  'シャツ': { icon: 'shirt', theme: 'sky', categoryLabel: 'Trang phục' },
  'コート': { icon: 'shirt', theme: 'stone', categoryLabel: 'Trang phục' },
  'セーター': { icon: 'shirt', theme: 'amber', categoryLabel: 'Trang phục' },
  'きもの': { icon: 'shirt', theme: 'rose', categoryLabel: 'Trang phục' },
  'スーツ': { icon: 'shirt', theme: 'indigo', categoryLabel: 'Trang phục' },

  // Tech & media
  'でんわ': { icon: 'phone', theme: 'emerald', categoryLabel: 'Thiết bị' },
  'けいたい': { icon: 'phone', theme: 'indigo', categoryLabel: 'Thiết bị' },
  'スマートフォン': { icon: 'phone', theme: 'indigo', categoryLabel: 'Thiết bị' },
  'パソコン': { icon: 'laptop', theme: 'indigo', categoryLabel: 'Thiết bị' },
  'コンピューター': { icon: 'laptop', theme: 'indigo', categoryLabel: 'Thiết bị' },
  'カメラ': { icon: 'camera', theme: 'stone', categoryLabel: 'Thiết bị' },
  'しゃしん': { icon: 'camera', theme: 'amber', categoryLabel: 'Hình ảnh' },
  'テレビ': { icon: 'tv', theme: 'stone', categoryLabel: 'Thiết bị' },
  'えいが': { icon: 'film', theme: 'rose', categoryLabel: 'Giải trí' },
  'おんがく': { icon: 'music', theme: 'indigo', categoryLabel: 'Giải trí' },
  'うた': { icon: 'music', theme: 'rose', categoryLabel: 'Giải trí' },
  'ピアノ': { icon: 'music', theme: 'stone', categoryLabel: 'Nhạc cụ' },
  'ギター': { icon: 'music', theme: 'amber', categoryLabel: 'Nhạc cụ' },

  // Transport & travel
  'くるま': { icon: 'car', theme: 'rose', categoryLabel: 'Phương tiện' },
  'じどうしゃ': { icon: 'car', theme: 'rose', categoryLabel: 'Phương tiện' },
  'タクシー': { icon: 'car', theme: 'amber', categoryLabel: 'Phương tiện' },
  'でんしゃ': { icon: 'train', theme: 'sky', categoryLabel: 'Phương tiện' },
  'ちかてつ': { icon: 'train', theme: 'indigo', categoryLabel: 'Phương tiện' },
  'しんかんせん': { icon: 'train', theme: 'sky', categoryLabel: 'Phương tiện' },
  'バス': { icon: 'bus', theme: 'emerald', categoryLabel: 'Phương tiện' },
  'じてんしゃ': { icon: 'bike', theme: 'emerald', categoryLabel: 'Phương tiện' },
  'ひこうき': { icon: 'plane', theme: 'sky', categoryLabel: 'Phương tiện' },
  'ふね': { icon: 'ship', theme: 'sky', categoryLabel: 'Phương tiện' },
  'くうこう': { icon: 'plane-takeoff', theme: 'sky', categoryLabel: 'Du lịch' },
  'きっぷ': { icon: 'ticket', theme: 'amber', categoryLabel: 'Đi lại' },
  'チケット': { icon: 'ticket', theme: 'amber', categoryLabel: 'Đi lại' },
  'パスポート': { icon: 'globe', theme: 'indigo', categoryLabel: 'Du lịch' },
  'りょこう': { icon: 'compass', theme: 'sky', categoryLabel: 'Du lịch' },
  'せかい': { icon: 'globe', theme: 'sky', categoryLabel: 'Địa lý' },
  'くに': { icon: 'globe', theme: 'indigo', categoryLabel: 'Địa lý' },

  // Places & home
  'いえ': { icon: 'home', theme: 'amber', categoryLabel: 'Nhà cửa' },
  'うち': { icon: 'home', theme: 'amber', categoryLabel: 'Nhà cửa' },
  'へや': { icon: 'door', theme: 'stone', categoryLabel: 'Nhà cửa' },
  'ドア': { icon: 'door', theme: 'stone', categoryLabel: 'Nhà cửa' },
  'ベッド': { icon: 'bed', theme: 'indigo', categoryLabel: 'Nội thất' },
  'いす': { icon: 'chair', theme: 'amber', categoryLabel: 'Nội thất' },
  'でんき': { icon: 'lamp', theme: 'amber', categoryLabel: 'Nhà cửa' },
  'おふろ': { icon: 'bath', theme: 'sky', categoryLabel: 'Nhà cửa' },
  'かいしゃ': { icon: 'building', theme: 'stone', categoryLabel: 'Địa điểm' },
  'じむしょ': { icon: 'building', theme: 'stone', categoryLabel: 'Địa điểm' },
  'ホテル': { icon: 'building', theme: 'indigo', categoryLabel: 'Địa điểm' },
  'だいがく': { icon: 'school', theme: 'indigo', categoryLabel: 'Địa điểm' },
  'がっこう': { icon: 'school', theme: 'indigo', categoryLabel: 'Địa điểm' },
  'きょうしつ': { icon: 'school', theme: 'amber', categoryLabel: 'Địa điểm' },
  'びょういん': { icon: 'hospital', theme: 'rose', categoryLabel: 'Y tế' },
  'くすり': { icon: 'pill', theme: 'emerald', categoryLabel: 'Y tế' },
  'ねつ': { icon: 'thermometer', theme: 'rose', categoryLabel: 'Sức khỏe' },
  'ぎんこう': { icon: 'bank', theme: 'emerald', categoryLabel: 'Địa điểm' },
  'デパート': { icon: 'store', theme: 'rose', categoryLabel: 'Mua sắm' },
  'スーパー': { icon: 'store', theme: 'emerald', categoryLabel: 'Mua sắm' },
  'コンビニ': { icon: 'store', theme: 'sky', categoryLabel: 'Mua sắm' },
  'みせ': { icon: 'store', theme: 'amber', categoryLabel: 'Mua sắm' },

  // Food & drinks
  'コーヒー': { icon: 'coffee', theme: 'amber', categoryLabel: 'Đồ uống' },
  'こうちゃ': { icon: 'coffee', theme: 'amber', categoryLabel: 'Đồ uống' },
  'おちゃ': { icon: 'coffee', theme: 'emerald', categoryLabel: 'Đồ uống' },
  'みず': { icon: 'water', theme: 'sky', categoryLabel: 'Đồ uống' },
  'ビール': { icon: 'beer', theme: 'amber', categoryLabel: 'Đồ uống' },
  'おさけ': { icon: 'beer', theme: 'amber', categoryLabel: 'Đồ uống' },
  'ごはん': { icon: 'utensils', theme: 'amber', categoryLabel: 'Ẩm thực' },
  'あさごはん': { icon: 'utensils', theme: 'amber', categoryLabel: 'Ẩm thực' },
  'ひるごはん': { icon: 'utensils', theme: 'amber', categoryLabel: 'Ẩm thực' },
  'ばんごはん': { icon: 'utensils', theme: 'amber', categoryLabel: 'Ẩm thực' },
  'りょうり': { icon: 'utensils', theme: 'rose', categoryLabel: 'Ẩm thực' },
  'レストラン': { icon: 'utensils', theme: 'rose', categoryLabel: 'Địa điểm' },
  'りんご': { icon: 'apple', theme: 'rose', categoryLabel: 'Hoa quả' },
  'くだもの': { icon: 'apple', theme: 'rose', categoryLabel: 'Hoa quả' },
  'さかな': { icon: 'fish', theme: 'sky', categoryLabel: 'Thực phẩm' },
  'たまご': { icon: 'egg', theme: 'amber', categoryLabel: 'Thực phẩm' },
  'ケーキ': { icon: 'cake', theme: 'rose', categoryLabel: 'Đồ ngọt' },
  'おかし': { icon: 'cake', theme: 'rose', categoryLabel: 'Đồ ngọt' },
  'たんじょうび': { icon: 'cake', theme: 'rose', categoryLabel: 'Dịp đặc biệt' },

  // Nature & weather
  'てんき': { icon: 'sun', theme: 'amber', categoryLabel: 'Thời tiết' },
  'はれ': { icon: 'sun', theme: 'amber', categoryLabel: 'Thời tiết' },
  'くもり': { icon: 'cloud', theme: 'stone', categoryLabel: 'Thời tiết' },
  'あめ': { icon: 'rain', theme: 'sky', categoryLabel: 'Thời tiết' },
  'ゆき': { icon: 'snow', theme: 'sky', categoryLabel: 'Thời tiết' },
  'かぜ': { icon: 'wind', theme: 'sky', categoryLabel: 'Thời tiết' },
  'たいふう': { icon: 'wind', theme: 'stone', categoryLabel: 'Thời tiết' },
  'つき': { icon: 'moon', theme: 'indigo', categoryLabel: 'Thiên nhiên' },
  'よる': { icon: 'moon', theme: 'indigo', categoryLabel: 'Thời gian' },
  'やま': { icon: 'mountain', theme: 'emerald', categoryLabel: 'Thiên nhiên' },
  'き': { icon: 'tree', theme: 'emerald', categoryLabel: 'Thiên nhiên' },
  'もり': { icon: 'tree', theme: 'emerald', categoryLabel: 'Thiên nhiên' },
  'はやし': { icon: 'tree', theme: 'emerald', categoryLabel: 'Thiên nhiên' },
  'はな': { icon: 'flower', theme: 'rose', categoryLabel: 'Thiên nhiên' },
  'さくら': { icon: 'flower', theme: 'rose', categoryLabel: 'Thiên nhiên' },
  'うみ': { icon: 'water', theme: 'sky', categoryLabel: 'Thiên nhiên' },
  'かわ': { icon: 'water', theme: 'sky', categoryLabel: 'Thiên nhiên' },

  // Animals
  'ねこ': { icon: 'cat', theme: 'amber', categoryLabel: 'Động vật' },
  'いぬ': { icon: 'dog', theme: 'amber', categoryLabel: 'Động vật' },
  'とり': { icon: 'bird', theme: 'sky', categoryLabel: 'Động vật' },

  // People & relations
  'ともだち': { icon: 'users', theme: 'emerald', categoryLabel: 'Con người' },
  'かぞく': { icon: 'users', theme: 'rose', categoryLabel: 'Gia đình' },
  'せんせい': { icon: 'person', theme: 'indigo', categoryLabel: 'Nghề nghiệp' },
  'きょうし': { icon: 'person', theme: 'indigo', categoryLabel: 'Nghề nghiệp' },
  'がくせい': { icon: 'person', theme: 'sky', categoryLabel: 'Con người' },
  'いしゃ': { icon: 'person', theme: 'emerald', categoryLabel: 'Nghề nghiệp' },
  'こいびと': { icon: 'heart', theme: 'rose', categoryLabel: 'Con người' },

  // Clock / time objects
  'じかん': { icon: 'clock', theme: 'indigo', categoryLabel: 'Thời gian' },
  'いま': { icon: 'clock', theme: 'indigo', categoryLabel: 'Thời gian' },
};

export function getConcreteVisual(jp: string, kanji: string): ConcreteVisualInfo | null {
  const baseJp = normalizeHeadword(jp);
  const baseKanji = kanji.trim();
  return CONCRETE_MAP[baseJp] || CONCRETE_MAP[baseKanji] || null;
}
