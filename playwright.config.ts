import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
export default defineConfig({
  testDir:'./e2e',
  retries:0,
  workers:2,fullyParallel:true,
  reporter:'list',
  timeout:70000,
  expect:{timeout:15000},
  use:{
    actionTimeout:16000,
    baseURL:process.env.ROOKERY_URL??'http://127.0.0.1:5173/',
    viewport:{width:1366,height:830},
    launchOptions:existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium',args:['--no-sandbox']}:undefined
  }
})

