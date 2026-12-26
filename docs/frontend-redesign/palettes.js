// Each pair defines a light and a dark surface. Hex values are sRGB.
const colorSets = (() => {
  const roles = 'bg side sub ink muted line edge hover action on soft link focus nav nav-ink nav-muted nav-selected nav-link sky iris petal'.split(' ')
  const parse = (names, values) => {
    const list = values.trim().split(/\s+/)
    if(list.length!==names.length || !list.every(v=>/^[a-f0-9]{6}$/i.test(v))) throw Error('Invalid palette')
    return Object.fromEntries(names.map((name,i)=>[name,'#'+list[i].toUpperCase()]))
  }
  const states = {
    light: '186345 E5F3EB 814908 FFF0CE A72E40 FBEAEC',
    dark: '86D7AF 18382B F5C77E 402E18 FFA2AA 41212B'
  }
  const sets = [
    {
      id:'ink', name:'暖灰墨黑', label:'A', mood:'极简中性', start:'light',
      use:'适合每天审查代码。暖灰负责分区，最深的黑色只给文字和主操作。',
      ref:'Geist × Linear', url:'https://vercel.com/geist/colors',
      light:'FEFEFD F3F3F0 F9F9F7 22231F 5B5D57 E3E4DF 868981 EBEBE7 242521 FFFFFF EAEAE6 333730 535950 F0F0EC 242521 595C55 FFFFFF 1F211D C0C4BA 999D93 D0C9BE',
      dark: '1A1B1A 212220 1E1F1D F3F3EE B5B7AF 383B36 81847A 30322F ECEDE6 20211F 33362F E5E8DF C8CFBF 141513 ECEDE7 B4B6AE 343630 F7F8F2 555B51 41463D 676154'
    },
    {
      id:'navy', name:'藏青冰蓝', label:'B', mood:'深浅分区', start:'light',
      use:'适合多仓库切换。用整块藏青色固定导航，冰蓝只强调当前入口。',
      ref:'Nord', url:'https://www.nordtheme.com/docs/colors-and-palettes/',
      light:'FFFFFF EEF3F8 F6F9FC 18293A 526476 DCE5ED 76899C E7EEF5 23557F FFFFFF E3EFF9 204F77 246398 142A40 EBF3FB B6CDDF 2B4A66 DBF1FF 9BC8DB 7695B0 C3D3E6',
      dark: '172431 1B2B3B 1B2A38 E4EFFA A8BFD2 33495D 748CA1 293E52 97CDF0 102A40 25445E B7DFFC 86C8F0 101C29 E1ECF9 ACC4DB 274664 C3E7FE 425F78 244662 638399'
    },
    {
      id:'clay', name:'纸白陶橙', label:'C', mood:'纸张暖色', start:'light',
      use:'适合长回答、文档和周报。暖白压低冷光感，陶橙标记可操作位置。',
      ref:'Flexoki', url:'https://stephango.com/flexoki',
      light:'FFFDF7 F5EFE3 FAF6ED 32281F 685D50 E9E1D2 948269 F3EBDD A3461D FFFFFF FAE9DA 8B3B18 984615 F1EADB 352D25 685C4D FFFCF4 8B3B18 E9CAA3 C48762 F0D4AD',
      dark: '231E19 2B241F 28221E F8EDDA C5B6A5 453B33 9D8874 3A3029 F4A16B 341E0F 492F20 F8B786 F6AF79 1B1713 F7EAD9 CAB9A9 432F20 FAC29A 986147 71432B B28156'
    },
    {
      id:'pine', name:'雾灰松绿', label:'D', mood:'低饱和自然色', start:'dark',
      use:'适合知识库与阅读。暗色用松绿灰替代蓝灰，CI 结果始终附文字与图标。',
      ref:'Everforest', url:'https://github.com/sainnhe/everforest/blob/master/palette.md',
      light:'FCFDF9 EDF2EB F5F8F1 22342C 53645B DDE6DC 778B7C E5EDE3 285A45 FFFFFF E1EFE4 204E3D 2C644D E7EEE5 1D3529 506255 F8FBF5 234D38 B1CAB8 709980 CFCE95',
      dark: '17241F 20312A 1C2B25 E6EEE5 A6BDB0 35483D 728E80 2A4036 B7D6AA 182D21 304938 CBE6C4 A3D6B5 101D18 E4F0E1 ABC4B5 2D4537 D6EEC9 4E7564 3B5B42 818A5C'
    },
    {
      id:'berry', name:'黑樱桃', label:'E', mood:'暖调酒红', start:'dark',
      use:'适合希望有鲜明品牌感的团队。酒红集中在导航和按钮，错误仍配叉号与说明。',
      ref:'Rosé Pine', url:'https://rosepinetheme.com/palette/',
      light:'FFFCFC F7EFF1 FBF6F7 34232C 705965 E9DDE1 99828D F1E6EA 853955 FFFFFF F7E6ED 7B324C 944160 492331 FCF1F3 E5C2CB 6B354B FCECF0 E7BCAD A7677C E0ABBE',
      dark: '241A20 30232B 2B2027 F7EBEF CAB1BE 4A3540 A17E90 432E39 EFA8BF 431527 502F40 F7B7CC F2A8C0 1C1318 F9EEF2 D6B9C6 4B2E3C FBD0DF B7787B 6C324B 955F77'
    },
    {
      id:'lime', name:'炭黑青柠', label:'F', mood:'强对比亮色', start:'dark',
      use:'适合深色演示。青柠只点亮关键按钮，搭配深色文字。长文区保持中性炭黑。',
      ref:'Radix Colors', url:'https://www.radix-ui.com/colors/docs/palette-composition/composing-a-palette',
      light:'FDFEFA F1F3EB F8F9F4 242920 5C6353 E0E5D7 818A72 E9EFE0 D2F36B 1D270E EAF5CD 394F0D 4C660D 20231D F1F5E9 C3CAB8 394331 E3FF98 C7D38D 859C54 D6DBAB',
      dark: '191B1D 222527 1F2224 F0F2EF B1B9B7 393D3C 808B84 303434 D2F36B 1D270E 323F23 D8F396 C0EB66 111414 F1F4ED B8C3BA 303B24 E1FB9C 60776B 53603F 7E894D'
    }
  ]
  function paint(s,mode){
    const colors=parse(roles,s[mode])
    const status=parse(['ok','okbg','warn','warnbg','bad','badbg'],states[mode])
    return {...colors,...status,'top-muted':colors.muted,tint:colors.side,haze:colors.line,strong:colors.link}
  }
  function css(el,values){for(const [key,value] of Object.entries(values)) el.style.setProperty('--'+key,value)}
  return {sets,paint,css}
})()
