import { ITEMS } from './tour/content.js'
import { DEEDS, SPACE_LIST, RULES, streetOf } from './empire/content.js'
import * as city from './empire/rules.js'

export const titleFor = pos => {
  const square = SPACE_LIST[pos]
  return square.deed != null ? DEEDS[square.deed].name : {
    porch:'Payday',mail:'Press',coal:'Fine',stocking:'Buzz',cocoa:'Tip jar',
    timeout:'Benched',caught:'Curfew',shopping:'Tab'
  }[square.type]
}
export const venueNames = {
  bonus:'Sold out', curfew:'Curfew', detour:'Detour', roast:'Roast',
  switch:'Swap dates',express:'Express', remix:'Remix',tips:'Tips',encore:'Encore'
}

function deedNote(s, d) {
  const x = DEEDS[d]
  if (x.kind === 'works') return 'Collect $2 per pip rolled, or $5 if you own both'
  if (x.kind === 'stop') return 'Own more buses to raise fares from $12 to $100'
  const street = streetOf(d)
  return street.name + '  /  ' + street.deeds.filter(k=>s.owner[k]===s.prompt.player).length +
    ' of ' + street.deeds.length + ' owned  /  $' + x.fee + ' base fee'
}

// Only the seat that owns a prompt can answer. All shown actions are generated
// from the rules on both the client and the server. No freeform remote offers.
export function choices(s) {
  const q = s.prompt, p = s.players[q?.player], opts = []
  if (!p) return opts
  function add(label, action, note='', tile=null) {
    opts.push({ label, action, note, tile })
  }
  const yesNo = (yes,type,note,tile) => {
    add(yes,{type,yes:true},note,tile)
    add('Pass',{type,yes:false},note,tile)
  }
  switch(q.kind) {
    case 'menu': {
      if (p.inTimeout) {
        add('Try for doubles',{type:'tryDoubles'},'Roll a pair to get back on the bill')
        if (p.cards.some(c=>c.id==='pass')) add('Use backstage pass',{type:'passOut'})
        if (p.cookies>=RULES.timeoutFine) add('Pay $'+RULES.timeoutFine+' and roll',{type:'payOut'})
      } else add('Roll dice',{type:'roll'},s.star ? 'Stop by the gold star to book a headline slot' : 'Buy a whole color group to upgrade your venues')
      if (s.star) {
        for (const slot of q.items) {
          const item = ITEMS[p.items[slot]]
          add('Use '+item.name,{type:'item',slot},item.desc)
        }
      } else {
        for (const d of city.ownedBy(s,p.id)) {
          const x=DEEDS[d]
          if (city.canBuild(s,p.id,d)) add('Upgrade '+x.name+'  $'+x.house,{type:'build',deed:d},'Increase your fee at '+x.name)
          if (city.canDig(s,p.id,d)) add('Reopen '+x.name+'  $'+city.digCost(d),{type:'dig',deed:d},'Earn venue fees again')
        }
        if (s.tf.offers < city.MAX_OFFERS) {
          for (const seller of s.players) if (seller!==p && !seller.out) {
            for (const d of city.tradeable(s,seller.id)) {
              const price = Math.ceil(DEEDS[d].price*1.4)
              if (price>p.cookies) continue
              const offer={to:seller.id,get:d,give:-1,giveCookies:price,getCookies:0}
              add('Bid $'+price+' for '+DEEDS[d].name,{type:'trade',offer},'Offer cash to '+seller.name+' for their listing')
            }
          }
        }
      }
      break
    }
    case 'tradeReply': {
      const {give,get,giveCookies,getCookies}=q.offer
      const what=(deed,cash)=>[DEEDS[deed]?.name,cash?'$'+cash:''].filter(Boolean).join(' + ')
      yesNo('Accept trade','reply','Get '+what(give,giveCookies)+' for '+what(get,getCookies));break
    }
    case 'target':
      for (const target of q.options) add(s.players[target].name,{type:'target',target},
        q.item ? ITEMS[q.item].desc : q.purpose==='gadget'?'Bench a rival':'Swap spots with a rival',s.players[target].pos)
      if (q.cancel) add('Cancel',{type:'cancel'})
      break
    case 'fork':
      for (const o of q.options) add(o.name+'   /   '+o.toStar+' to star',{type:'fork',to:o.to},q.left+' steps left on this roll',o.to)
      break
    case 'buyStar':
      yesNo('Book star  $'+q.price,'buy','Your headline count decides the winner',s.star.space);break
    case 'shop':
      yesNo(ITEMS[q.item].name+'  $'+q.price,'shop',ITEMS[q.item].desc);break
    case 'itemFull':
      q.items.forEach((id,index)=>add('Drop '+ITEMS[id].name,{type:'discard',index},'You can only carry two perks'));break
    case 'goal':
      add('Hit the beat!',{type:'goal'},'Confirm when the cursor enters the gold zone');break
    case 'buy':
      if (p.cookies>=q.price) yesNo('Buy '+DEEDS[q.deed].name+'  $'+q.price,'buy',deedNote(s,q.deed))
      else add('Pass',{type:'buy',yes:false},'You need $'+q.price+' to buy '+DEEDS[q.deed].name)
      break
    case 'pickStop':
      for (const to of q.options) add(titleFor(to),{type:'pick',to},'Choose a bus stop',to)
      break
    case 'freeHouse':
      for (const deed of q.options) add('Upgrade '+DEEDS[deed].name,{type:'pick',deed},'Free venue upgrade')
      break
    case 'raise':
      add('Raise cash automatically',{type:'auto'},'You owe $'+q.owed+' in fees')
      break
  }
  if ((!s.star && q.kind==='menu') || q.kind==='raise') {
    for (const deed of city.ownedBy(s,p.id)) {
      const x=DEEDS[deed]
      if (city.canSell(s,p.id,deed)) add('Downgrade '+x.name+'  +$'+city.buildSale(deed),{type:'sell',deed},'Sell one upgrade for half its cost')
      if (city.canTuck(s,p.id,deed)) add('Close '+x.name+'  +$'+city.tuckValue(deed),{type:'tuck',deed},'Stop collecting fees until you reopen')
    }
  }
  return opts
}
