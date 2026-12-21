import { defineStore } from 'pinia'
import { getTown } from '@/api/v3-town'
import { townGame } from './townGame'

export const useTownStore = defineStore('town', () => townGame('town', getTown))
