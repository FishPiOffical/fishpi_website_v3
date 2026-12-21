import { defineStore } from 'pinia'
import { getFarm } from '@/api/v3-farm'
import { townGame } from './townGame'

export const useFarmStore = defineStore('farm', () => townGame('farm', getFarm))
