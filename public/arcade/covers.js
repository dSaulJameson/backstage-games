// Poster labels and cover comics, shared by the live library and the
// thumbnail generator in scripts/check-home.mjs.
export const features={royale:['BATTLE ROYALE','big-jay-oakerson','#ec1858'],hecklers:['1–4 · CO-OP','shane-gillis','#e32852'],kart:['RACING','josie-marcellino','#133eae'],
  wrestling:['WRESTLING','zac-amico','#6e44db'],tour:['PARTY BOARD','kim-congdon','#d37213'],
  empire:['PROPERTY','tim-dillon','#197762'],snowball:['SURVIVAL','dan-soder','#4787fa']}
export const label=item=>features[item.id]?.[0]||{'2v2':'2 VS 2','1v3':'1 VS 3',ffa:'FREE-FOR-ALL'}[item.layout]
