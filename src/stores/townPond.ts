import { defineStore } from 'pinia'
import { getPond } from '@/api/v3-town-pond'
import { townGame } from './townGame'

export const useTownPond = defineStore('townPond', () => townGame('town/pond', getPond))
