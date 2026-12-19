// Original street cast. Cache the inked head plates only when a scene introduces them.
const cast={
  heckler:['tee','#ab243c','#332438','#ffcf50',1.24,1.01,'#ffc08c','#c36a46','#7b332a','#ffdfa3'],
  filmer:['track','#174262','#23213a','#69e8ee',.94,.94,'#b57952','#854330','#4e2325','#e39c68'],
  critic:['jacket','#292439','#3c3146','#c0d2ee',.98,1.06,'#9c6246','#69332c','#421e26','#d59064'],
  stag:['tee','#bb3785','#3a2466','#77ffcf',1.11,.99,'#ffaf81','#c25846','#882833','#ffdfa6'],
  booker:['jacket','#542047','#201627','#fcd052',1.42,1.11,'#dc8754','#a24432','#631c26','#ffbc76']
}
const plates=new Map()
export function enemyLook(type){
  if(plates.has(type))return plates.get(type)
  const [top,shirt,pants,accent,build,height,skin,shadow,umber,shine]=cast[type]
  const portrait=document.createElement('canvas')
  const scale=type==='booker'||type==='stag'?2:1
  portrait.width=240*scale
  portrait.height=280*scale
  // The fighter renderer accepts decoded images with intrinsic dimensions.
  portrait.naturalWidth=portrait.width
  portrait.naturalHeight=portrait.height
  const look={top,shirt,pants,accent,build,height,skin,shadow,portrait}
  const c=portrait.getContext('2d')
  c.scale(scale,scale)
  illustrate(c,type,{skin,shadow,umber,shine,accent})
  plates.set(type,look)
  return look
}
function illustrate(c,id,{skin,shadow,umber,shine,accent}){
  const ink='#180f1d', cream='#fff3cc', white='#fffef1',gold='#ffc137'
  const rebel=id==='heckler',filmer=id==='filmer',critic=id==='critic'
  const party=id==='stag',boss=id==='booker'
  c.lineJoin=c.lineCap='round'
  function path(d,fill,border,width=3){
    const p=new Path2D(d)
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke(p)}
    return p
  }
  const stroke=(d,col=ink,width=2)=>path(d,null,col,width)
  const rim=(d,fill,w=4)=>path(d,fill,ink,w)
  function oval(x,y,w,h,col,edge,thick=3){
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2)
    c.fillStyle=col;c.fill()
    if(edge){c.strokeStyle=edge;c.lineWidth=thick;c.stroke()}
  }
  function bevel(a,b,d,e,x=45,y=256,u=172,v=63){
    const g=c.createLinearGradient(x,y,u,v)
    ;[a,b,d,e].forEach((col,i)=>g.addColorStop([0,.38,.69,1][i],col))
    return g
  }
  function hatch(x,y,n,size=8,dx=3,color='#35132165'){
    for(let i=0;i<n;i++)stroke('M'+(x+i*dx)+' '+(y-i*.65)+'l'+(size*.62)+' -'+(size+(i%3)),color,1.4)
  }
  const flesh=bevel(umber,shadow,skin,shine)
  const silver=bevel('#3c3855','#837e99','#d9dcef','#fff7ce')
  const dark=bevel('#110b19','#201328','#48324a','#695b74')
  const flame=bevel('#50122a','#a72a19','#f45c18','#ffe57e')
  const blond=bevel('#652536','#b55223','#ffae34','#fff3a0')
  // Layer the hair behind the ears and leave a clean, unpainted alpha channel.
  if(rebel){
    rim('M66 183Q20 161 27 101L41 72 40 45 56 50 73 22 88 32 99 9 117 19 148 7 149 20 184 16 176 31 211 39 186 64 121 99Z',flame,6)
    path('M50 50L77 35 75 56 103 21 99 45 136 14 128 39 164 22 148 45 201 39 161 56 88 75Z','#ff9c2e')
  }
  if(critic){
    rim('M67 197L24 184 34 180 11 159 28 158 10 133 23 135 11 103 30 113 15 75 34 84 27 44 45 58 44 24Q71 55 88 50L108 189Z',silver,6)
    stroke('M27 95Q34 107 55 114M43 125L23 118M22 149L40 156M47 67L57 79','#676486',3)
  }
  if(party){
    rim('M103 195L29 201 39 183 13 182 27 154 12 145 24 128Q-1 73 52 74L110 139Z',blond,5)
  }
  const profiles={
    heckler:'M44 140Q27 74 94 56Q159 27 192 74L206 112 200 127Q215 142 203 162L214 185 218 227Q213 267 177 270Q133 271 99 245L52 202Z',
    filmer:'M42 147Q28 83 107 68L189 70Q204 94 196 120L201 150 194 167 204 184 198 212Q195 257 165 265Q144 269 127 255L78 219 52 178Z',
    critic:'M47 138Q26 65 95 35Q170 7 189 62L200 103 194 120 193 164 205 193 200 211 204 233Q204 252 162 264L125 248 68 197Z',
    stag:'M44 134Q40 75 102 63Q157 52 185 83L197 109 194 128Q219 152 201 175L213 202 204 237Q189 265 156 264L97 242 53 194Z',
    booker:'M34 113L90 61Q186 24 192 83L203 110 194 132 210 156 206 176 222 216 210 246 186 263 133 266 85 239 47 192Z'
  }
  const outline=rim(profiles[id],flesh,6)
  c.save();c.clip(outline)
  path('M16 131L53 100 87 106 80 139 115 153 82 165 77 195 101 190 96 210 130 252 178 270 100 283 30 230Z',shadow)
  path('M43 123L74 100 62 135 74 161 61 177 78 179 87 199 84 211 141 264 94 255 27 185Z',umber)
  path('M98 110L111 84 154 73 188 76 194 103 155 97 126 103Z',shine)
  path('M183 72L207 96 196 123 185 127 182 153 192 175 206 161 213 128Z',shadow)
  path('M86 137L97 117 135 110 158 121 141 141 119 146 112 159 87 150Z',shadow)
  path('M99 149L114 139 141 145 157 157 138 158 103 173 86 169Z',skin)
  path('M101 154L112 146 144 151 129 155 116 155Z',shine)
  path('M83 168L93 186 112 174 139 175 127 198 127 219 151 244 188 246 215 220 215 247 168 266 132 248 88 209Z',shadow)
  path('M103 172L111 164 141 162 133 180 117 181Z',skin)
  path('M130 238Q174 220 205 228L189 246 165 251Z',skin)
  path('M153 246L173 239 193 238 179 246Z',shine)
  hatch(78,182,5);hatch(85,195,6,12);hatch(113,228,7,9)
  c.restore()
  // Ear cartilage, inner shadow and jewellery.
  rim('M66 143Q49 108 31 128Q17 145 40 170Q59 191 68 172L71 162',skin,4)
  path('M61 143Q43 119 35 138L41 153 50 151 54 166 64 166 57 151Z',umber)
  stroke('M43 143Q42 134 49 138L54 143M41 162L53 173 61 173',shine,3)
  if(rebel||boss) {
    oval(57,174,7,9,gold,ink,2)
    oval(55,170,3,3,white)
  }
  if(filmer){
    stroke('M50 155L51 183Q50 203 71 221',ink,6)
    stroke('M50 155L51 183Q50 203 71 221','#87d4fd',3)
    oval(50,150,8,11,white,ink,3)
    oval(53,146,3,4,'#3786b2')
  }
  // Distinct jaw planes and facial hair.
  if(rebel){
    rim('M65 110L79 111 82 155 96 168 91 183 106 176 112 193 124 193 146 231 171 246 204 238 214 219 220 229 217 249 206 246 194 264 177 263 163 274 135 259 132 265 100 242 99 250 66 213 71 211 57 192 69 169Z',flame,4)
    path('M76 139L73 176 84 190 76 188 92 213 83 208 110 235 99 232 140 258 102 242 77 223 64 191Z','#541b25')
    stroke('M87 189L90 203 97 199 110 222M120 230L124 240 141 249M167 257L193 250','#ffb543',3)
  }
  if(filmer||party||boss) {
    c.save();c.clip(outline)
    for(let i=0;i<10;i++)hatch(77+7*i,210+5*i,4,4,3,'#33132277')
    hatch(150,256,11,5,4,'#42132465')
    c.restore()
  }
  function eye(x,y,w,h,twist,sleep=false){
    c.save()
    c.translate(x,y);c.rotate(twist);c.scale(w/44,h/16)
    path('M-26 -2Q-4 -25 26 -8L18 8 -6 14Z',umber)
    if(sleep) {
      stroke('M-24 6Q-5 -4 23 8',ink,6)
    }else{
      rim('M-22 1Q-8 -9 8 -7L22 -4 17 4Q2 12 -10 6Z',white,3)
      oval(9,0,7,8,ink)
      oval(11,-4,2.5,2.5,white)
      path('M-25 1Q-8 -15 22 -6L21 -4Q4 -6 -22 3Z',ink)
    }
    stroke('M-15 10Q-2 17 15 10',umber,2.3)
    stroke('M-18 13L-4 19',shine,2)
    c.restore()
  }
  if(!critic){
    eye(185,124,29,rebel?18:party?15:13,-.2)
    eye(125,125,46,boss?12:rebel?22:17,rebel?.19:filmer?-.18:.1,party)
  }
  if(rebel||boss){
    path('M85 111Q103 92 124 102L156 114 156 124 112 113 99 114 104 108Z',rebel?'#552023':ink,ink,2)
    path('M173 114L199 96 208 103 197 104 176 123Z',ink)
    stroke('M101 105Q116 99 139 112M194 103L184 110',rebel?'#da5720':'#826579',2)
    stroke('M143 96L158 110M170 94L164 109M132 87Q146 99 157 98M170 84L163 95',umber,2.5)
    stroke('M149 95L162 108M100 132L86 131M97 138L90 143',shadow,2)
    stroke('M146 100L157 110M151 86L169 83',shine,2)
  } else if(filmer){
    path('M82 114Q101 82 151 98L154 106Q112 93 82 114',ink)
    path('M173 110Q188 109 202 98L206 106 191 113 177 116Z',ink)
    stroke('M99 145Q127 154 150 135M129 146L146 142M104 91Q118 82 139 86',umber,2.4)
  }else if(party){
    path('M92 111Q122 82 153 111L152 117Q126 102 92 111M168 103Q187 80 201 102L187 98 172 110Z','#8c3223',ink,2)
    path('M80 154L100 140 142 153 113 181 90 175Z','#f344496b')
    stroke('M90 129L99 132M95 140L83 146M136 87L163 89',umber,2)
    star(99,157,11,'#ffe071')
    star(115,158,5,white)
  }else{
    stroke('M95 83Q146 63 175 76M104 88Q143 73 166 80M135 58Q171 57 184 70',umber,2)
    stroke('M110 87Q131 78 163 79M130 58Q150 51 173 61',shine,2)
    rim('M84 84Q117 103 155 98L148 111 123 111 96 100 102 100Z',silver,3)
    rim('M166 110Q170 91 200 81L197 93 191 92 188 101Z',silver,3)
    stroke('M62 124L101 117',ink,7)
    stroke('M62 123L101 116',gold,2)
    stroke('M146 118Q151 107 173 119',ink,6)
    for(const [x,rx]of [[184,21],[123,28]]){
      oval(x,123,rx+2,26,gold,ink,4)
      oval(x,123,rx-2,22,bevel('#15101d','#181324','#332747','#947596',x,145,x,97),ink,2)
      path('M'+(x-15)+' 119l15 -16h10l-24 25z','#d8f7ffa3')
      stroke('M'+(x-11)+' 134l21 -23',white,2)
      oval(x+10,135,4,2,'#c96b2c')
    }
    stroke('M95 141L88 149M96 146L92 153M116 155Q135 156 143 147',umber,2.5)
  }
  function star(x,y,r,color){
    let d=''
    for(let i=0;i<10;i++){
      const a=(i*2/10-.5)*Math.PI,m=i%2?r*.42:r
      d+=(i?'L':'M')+(x+m*Math.cos(a))+' '+(y+m*Math.sin(a))
    }
    path(d+'Z',color,ink,1)
  }
  // Foreshortened far cheek and nose.
  if(critic){
    rim('M164 114Q173 139 217 160L223 171 194 177 168 170 149 171 142 164',skin,3)
    path('M164 126L203 159 212 163 192 171 173 163Z',shine)
    path('M145 163L154 157 172 166 191 169 213 166 221 171 195 175 178 173 155 172Z',umber)
    stroke('M146 159L159 154 164 158',ink,3)
  }else{
    path('M153 123L144 145 133 154 148 167 171 174 186 164 169 148 163 124Z',shadow)
    rim('M170 122L183 140Q205 148 193 157L185 164 167 165 158 162 148 165Q134 164 142 150',skin,3.2)
    path('M161 125L173 139 189 150 179 156 161 151Z',shine)
    path('M139 155Q149 149 162 158L177 161 194 153 184 164 168 166 158 162 147 165 141 162Z',umber)
    path('M146 160Q156 153 166 162L154 161Z',ink)
    stroke('M173 147L184 150',cream,3)
    stroke('M138 156Q120 163 115 183M185 164L197 174',umber,3)
  }
  if(rebel){
    rim('M122 195Q129 170 156 170L178 172Q194 173 201 203L204 223Q202 235 182 237L165 235 146 227Z','#411021',4)
    path('M126 189Q150 160 188 180L191 190 170 185 169 178 160 178 159 187 141 189 130 196Z',cream,ink,2)
    stroke('M149 184L148 189M176 180L175 187','#ba7659',1.5)
    path('M145 218Q158 195 174 210Q188 200 201 221L196 228 165 227Z','#ed4352')
    path('M164 210Q182 212 183 218L158 216Z','#ff9081')
    rim('M151 226L149 217Q175 225 201 219L201 229Q179 245 151 226Z',cream,2)
    stroke('M159 239Q189 246 200 236',shine,2)
  }
  if(filmer){
    rim('M106 170Q127 190 195 179Q145 218 106 170Z',cream,3.5)
    path('M127 180L162 169 179 174 194 170 193 176 166 176 146 183Z',ink)
    stroke('M138 198Q160 208 180 193M106 161L104 172 97 177',umber)
    rim('M119 220L152 234 174 216 181 221 197 208 196 239 174 262 149 273 152 262 128 252Z',dark,4)
    stroke('M160 240L157 256M168 234L165 260M179 232L178 244','#896d84',2)
  }
  if(critic){
    stroke('M125 167Q113 182 119 201M198 176L211 198M152 214Q177 211 192 218',umber,3)
    rim('M140 207Q172 188 202 204L204 211Q185 204 140 211Z',umber,2)
    rim('M168 181L184 172Q193 171 198 184Q207 199 220 179Q215 208 187 199L169 192Q147 202 127 199Q107 198 99 178Q114 191 132 181Q148 164 168 181Z',silver,4)
    stroke('M114 188Q138 197 153 183M133 195L160 185M187 183L198 194','#725d68',2)
    stroke('M133 187Q144 180 154 181M196 188L204 193',white,3)
    path('M158 241L187 236 176 247 153 248Z',shine)
  }
  if(party){
    rim('M102 174Q128 195 168 174Q191 163 200 179L190 184 188 211Q177 240 144 218Q122 199 102 174Z','#52192c',4)
    rim('M109 179Q131 191 179 173L192 175 188 186Q170 196 125 194Z',cream,2)
    path('M148 205Q170 194 189 209L180 223Q158 229 148 205Z','#e64160')
    stroke('M126 211L150 225 176 231',shine,3)
  }
  if(boss){
    rim('M103 170Q135 192 198 168L206 178 189 209Q138 217 112 191Z','#461624',4)
    rim('M109 176Q135 189 201 172L193 200Q137 211 118 189Z',cream,2)
    path('M146 182L161 181 160 196 145 195Z',gold,ink,1.7)
    stroke('M122 188Q160 198 195 185M117 179L130 190M183 178L182 189M159 195L158 204','#9f5041',1.6)
    stroke('M150 190L157 184',white,3)
    path('M97 159L110 171 132 158 119 176 123 186 107 175 98 177Z',umber)
    stroke('M130 211Q163 226 195 211M150 232Q176 227 181 233M85 164L95 188 117 205',umber,2.3)
    path('M92 162L86 198 102 220 130 237 116 237 123 245 97 232 72 203 72 176Z',dark)
    path('M129 256L167 258 179 253 200 251 188 265 140 267Z',ink)
  }
  if(rebel){
    rim('M31 124Q24 53 82 49Q149 28 181 62L143 66 158 72 106 71 69 109 53 136 46 124Z',flame,4)
    path('M74 58L76 43 103 33 90 46 129 35 109 48 160 32 152 45 187 42 161 55 126 47Z','#f47b1a')
    path('M30 121Q38 71 75 75L103 71 73 103 58 122 46 118Z',shadow)
    hatch(48,103,9,12,3,umber)
    stroke('M32 98L68 80 49 95 72 88','#ffd373',3)
    stroke('M77 53L107 38 96 55 134 36 124 49 163 38M72 69L116 55 107 64 138 57','#ffb32a',3)
    path('M50 59L86 41 68 54 99 50 78 63 85 63 58 73Z','#82252b')
  }
  if(filmer){
    rim('M31 124Q6 115 26 90L15 83 23 66Q21 22 68 22L90 13Q161 -5 196 44L209 70 193 78 126 79 72 107 63 126Z',dark,5)
    path('M48 47L80 23Q119 16 149 35L90 30 79 37 99 43 59 43 41 60Z','#72558f')
    stroke('M53 78L33 60M42 73L15 82M104 21Q159 22 178 53M116 23L132 51','#21132e',3)
    rim('M19 101Q104 38 200 54L210 85Q124 75 52 131L25 132Z',bevel('#211633','#42305e','#6a438e','#ad77bb',18,130,189,52),5)
    stroke('M24 104Q103 49 198 58','#a57ac0',3)
    stroke('M60 116Q104 80 193 79','#251835',3)
    for(let i=0;i<21;i++){
      const x=28+8*i,y=101-.53*(x-28)+.00164*(x-28)**2
      stroke('M'+x+' '+y+'l6 17','#251733a8',1.9)
    }
    rim('M136 56L178 52 185 83 143 88Z',accent,2)
    path('M149 64L170 60 171 73 151 77Z',ink)
    oval(161,68,5,5,accent)
    oval(161,68,3,3,ink)
    stroke('M68 123L69 151 77 137 82 114',ink,5)
  }
  if(critic){
    rim('M51 133Q49 119 29 118Q6 45 65 27Q58 11 47 11Q85 0 112 26Q132 37 158 20Q152 42 112 42Q83 42 74 83L79 115 63 144Z',silver,4)
    path('M56 112L48 77 54 49 72 36 96 34 118 33Q68 42 69 77L76 107 66 122Z','#656181')
    stroke('M29 88Q30 26 90 26M43 93Q35 55 72 36M55 99L61 118M42 112L30 97','#e6eef7',4)
    stroke('M38 63L40 52 55 43M46 95L40 78 55 109M76 18L92 23','#5d5274',2)
  }
  if(party){
    rim('M32 119L11 99 31 102 18 77 33 84Q33 61 70 55L162 54Q191 45 216 93L190 85 203 109 164 90 161 99 130 81 104 107 95 95 80 132 73 119 70 147 51 119Z',blond,5)
    path('M21 89L51 99 45 86 81 76 63 97 89 93 64 112 66 122 33 112Z','#be5426')
    stroke('M88 85L112 73 108 90 131 77M146 78L168 88 168 80 191 87','#fff3a0',4)
    c.save();c.translate(117,68);c.rotate(-.12)
    rim('M-69 11L-88 -41 -47 -21 -33 -51 -7 -23 23 -53 33 -20 74 -42 62 12Q-7 1 -69 11Z',bevel('#bb5135','#d68114','#ffc337','#ffff75',-40,17,5,-38),4)
    for(const [x,y] of [[-88,-41],[-33,-51],[23,-53],[74,-42]])oval(x,y,5,5,gold,ink)
    path('M-62 5L-74 -26 -52 -9 -42 5M20 3L27 -17 49 -30 30 6',cream)
    rim('M-69 0Q-18 -9 65 0L62 17Q0 8 -68 15Z','#ff3d78')
    star(-8,4,18,accent);star(-48,6,10,gold);star(41,6,10,gold)
    c.restore()
  }
  if(boss){
    rim('M26 122Q1 46 63 47Q45 39 39 24Q66 34 96 25Q161 -10 200 25L218 21 211 34 224 42Q224 78 171 86L141 75 136 86 101 72 83 115 81 166 62 154 56 131Z',dark,6)
    path('M18 84Q33 46 84 56L59 49 96 52 122 65 97 65 110 70 83 84 72 116 65 106 65 131 45 111 28 117Z',ink)
    path('M24 86Q45 59 94 67Q56 71 47 83L73 81 47 92 67 98Q47 105 25 94Z',silver)
    path('M49 34L77 38Q150 3 181 23Q130 22 97 47L117 48 130 53 95 53Z','#89738a')
    path('M87 37L123 21 139 21 112 32 148 26 120 40 107 39 110 35Z','#dbb5ac')
    stroke('M122 50Q171 18 206 34M144 51Q180 34 205 41M159 60Q189 59 206 49','#83728a',4)
    stroke('M95 49L119 41M167 69Q209 72 224 42M65 68L49 76M29 100L57 97',ink,3)
    star(61,176,10,cream)
  }
}
