<script setup>
import { ref } from 'vue'
import Versions from './components/Versions.vue'

const ipcHandle = () => window.electron.ipcRenderer.send('ping')

// 应用搜索启动功能
const appName = ref('')
const searchResult = ref(null)
const isSearching = ref(false)

const searchAndLaunch = async () => {
  if (!appName.value.trim()) return

  isSearching.value = true
  searchResult.value = null

  try {
    const result = await window.api.searchAndLaunchApp(appName.value.trim())
    searchResult.value = result
  } catch (error) {
    searchResult.value = { success: false, error: error.message }
  } finally {
    isSearching.value = false
  }
}
</script>

<template>
  <img alt="logo" class="logo" src="./assets/electron.svg" />
  <div class="creator">Powered by electron-vite</div>

  <!-- 应用搜索启动测试 -->
  <div class="app-launcher">
    <h3>Windows 应用搜索启动</h3>
    <div class="search-box">
      <input
        v-model="appName"
        type="text"
        placeholder="输入应用名称，如：钉钉、微信、记事本"
        @keyup.enter="searchAndLaunch"
      />
      <button :disabled="isSearching" @click="searchAndLaunch">
        {{ isSearching ? '搜索中...' : '搜索并启动' }}
      </button>
    </div>
    <div v-if="searchResult" class="result" :class="{ success: searchResult.success }">
      <template v-if="searchResult.success">
        ✅ 成功启动: {{ searchResult.appName }}
      </template>
      <template v-else> ❌ 失败: {{ searchResult.error }} </template>
    </div>
  </div>

  <div class="text">
    Build an Electron app with
    <span class="vue">Vue</span>
  </div>
  <p class="tip">Please try pressing <code>F12</code> to open the devTool</p>
  <div class="actions">
    <div class="action">
      <a href="https://electron-vite.org/" target="_blank" rel="noreferrer">Documentation</a>
    </div>
    <div class="action">
      <a target="_blank" rel="noreferrer" @click="ipcHandle">Send IPC</a>
    </div>
  </div>
  <Versions />
</template>

<style scoped>
.app-launcher {
  margin: 20px 0;
  padding: 20px;
  border: 1px solid #444;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
}

.app-launcher h3 {
  margin: 0 0 15px 0;
  font-size: 16px;
  color: #42b883;
}

.search-box {
  display: flex;
  gap: 10px;
}

.search-box input {
  flex: 1;
  padding: 10px 15px;
  border: 1px solid #555;
  border-radius: 4px;
  background: #2c2c2c;
  color: #fff;
  font-size: 14px;
}

.search-box input:focus {
  outline: none;
  border-color: #42b883;
}

.search-box button {
  padding: 10px 20px;
  border: none;
  border-radius: 4px;
  background: #42b883;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.search-box button:hover:not(:disabled) {
  background: #33a06f;
}

.search-box button:disabled {
  background: #666;
  cursor: not-allowed;
}

.result {
  margin-top: 15px;
  padding: 10px 15px;
  border-radius: 4px;
  background: rgba(255, 0, 0, 0.1);
  color: #ff6b6b;
}

.result.success {
  background: rgba(66, 184, 131, 0.1);
  color: #42b883;
}
</style>
