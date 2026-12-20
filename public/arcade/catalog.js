import {royale} from './royale/index.js'
import {games as minis} from './minis/index.js'
import {games as boards} from './boards/index.js'
import {games as ring} from './ring/index.js'
import {street} from './street/index.js'
import {kart} from './kart/index.js'

export const catalog=new Map()
for(const game of [street,kart,...ring,...boards,...minis,royale]){
  if(catalog.has(game.id))throw Error('Duplicate arcade id '+game.id)
  catalog.set(game.id,minis.includes(game)?{...game,mini:true}:game)
}
