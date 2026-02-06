<script setup>
import { ref } from 'vue'

// 方式一：注册表查找
const jsAppName = ref('')
const jsAliases = ref('')
const jsResult = ref(null)
const jsSearching = ref(false)

// 方式二：原生API查找
const csharpAppName = ref('')
const csharpResult = ref(null)
const csharpSearching = ref(false)

// 快捷应用列表
const quickApps = ['微信', 'QQ', '钉钉', 'Chrome', 'VSCode', '记事本']

// 方式一：注册表查找并启动
const jsSearchAndLaunch = async () => {
  if (!jsAppName.value.trim()) return
  jsSearching.value = true
  jsResult.value = null
  try {
    jsResult.value = await window.api.jsSearchAndLaunch(
      jsAppName.value.trim(),
      jsAliases.value.trim()
    )
  } catch (error) {
    jsResult.value = { success: false, error: error.message, method: '注册表' }
  } finally {
    jsSearching.value = false
  }
}

// 方式二：原生API查找并启动
const csharpSearchAndLaunch = async () => {
  if (!csharpAppName.value.trim()) return
  csharpSearching.value = true
  csharpResult.value = null
  try {
    csharpResult.value = await window.api.csharpSearchAndLaunch(csharpAppName.value.trim())
  } catch (error) {
    csharpResult.value = { success: false, error: error.message, method: '原生API' }
  } finally {
    csharpSearching.value = false
  }
}

// 快速填入（左侧）
const jsQuickFill = (name) => {
  jsAppName.value = name
  jsAliases.value = ''
}

// 快速填入（右侧）
const csharpQuickFill = (name) => {
  csharpAppName.value = name
}
</script>

<template>
  <div class="container">
    <h1 class="title">应用启动器对比测试</h1>

    <div class="cards">
      <!-- 左侧卡片：注册表查找方式 -->
      <div class="card">
        <div class="card-header registry">
          <div class="header-main">
            <h2>方式一：注册表查找</h2>
            <span class="badge">非原生</span>
          </div>
          <p class="header-desc">通过注册表搜索 + PowerShell 命令启动</p>
        </div>

        <div class="card-body">
          <div class="input-group">
            <label>应用名称</label>
            <input
              v-model="jsAppName"
              type="text"
              placeholder="应用名称，如：微信"
              @keyup.enter="jsSearchAndLaunch"
            />
          </div>

          <div class="input-group">
            <label>别名（可选）</label>
            <input
              v-model="jsAliases"
              type="text"
              placeholder="多个别名用逗号分隔，如：WeChat, WeiXin"
              @keyup.enter="jsSearchAndLaunch"
            />
          </div>

          <button class="btn btn-primary" :disabled="jsSearching" @click="jsSearchAndLaunch">
            {{ jsSearching ? '查找启动中...' : '查找并启动' }}
          </button>

          <div v-if="jsResult" class="result" :class="jsResult.success ? 'success' : 'error'">
            <div class="result-status">
              {{ jsResult.success ? '✅ 成功' : '❌ 失败' }}
              <span v-if="jsResult.searchTime" class="time">耗时: {{ jsResult.searchTime }}ms</span>
            </div>
            <div v-if="jsResult.path" class="result-path">路径: {{ jsResult.path }}</div>
            <div v-if="jsResult.error" class="result-error">错误: {{ jsResult.error }}</div>
          </div>

          <div class="quick-apps">
            <span class="quick-label">快速填入：</span>
            <span v-for="app in quickApps" :key="app" class="quick-tag" @click="jsQuickFill(app)">
              {{ app }}
            </span>
          </div>
        </div>
      </div>

      <!-- 右侧卡片：原生API方式 -->
      <div class="card">
        <div class="card-header native">
          <div class="header-main">
            <h2>方式二：写个原生程序，通过与他通信调用 Windows API</h2>
            <span class="badge">原生</span>
          </div>
          <p class="header-desc">
            通过 Windows Shell API 搜索，支持 UWP 应用（如新版记事本、计算器等商店应用）
          </p>
        </div>

        <div class="card-body">
          <div class="input-group">
            <label>应用名称</label>
            <input
              v-model="csharpAppName"
              type="text"
              placeholder="应用名称，如：微信"
              @keyup.enter="csharpSearchAndLaunch"
            />
          </div>

          <div class="input-group placeholder">
            <label>&nbsp;</label>
            <div class="placeholder-text">（原生方式暂无别名支持）</div>
          </div>

          <button
            class="btn btn-primary"
            :disabled="csharpSearching"
            @click="csharpSearchAndLaunch"
          >
            {{ csharpSearching ? '查找启动中...' : '查找并启动' }}
          </button>

          <div
            v-if="csharpResult"
            class="result"
            :class="csharpResult.success ? 'success' : 'error'"
          >
            <div class="result-status">
              {{ csharpResult.success ? '✅ 成功' : '❌ 失败' }}
              <span v-if="csharpResult.fromCache" class="cache-tag">缓存</span>
              <span v-if="csharpResult.searchTime" class="time"
                >耗时: {{ csharpResult.searchTime }}ms</span
              >
            </div>
            <div v-if="csharpResult.path" class="result-path">路径: {{ csharpResult.path }}</div>
            <div v-if="csharpResult.error" class="result-error">错误: {{ csharpResult.error }}</div>
          </div>

          <div class="quick-apps">
            <span class="quick-label">快速填入：</span>
            <span
              v-for="app in quickApps"
              :key="app"
              class="quick-tag"
              @click="csharpQuickFill(app)"
            >
              {{ app }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container {
  padding: 30px;
  min-height: 100vh;
  background: #1a1a2e;
}

.title {
  text-align: center;
  color: #fff;
  margin-bottom: 30px;
  font-size: 24px;
  font-weight: 500;
}

.cards {
  display: flex;
  gap: 24px;
  max-width: 1200px;
  margin: 0 auto;
}

.card {
  background: #16213e;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.card:first-child {
  flex: 4;
}

.card:last-child {
  flex: 6;
}

.card-header {
  padding: 16px 20px;
}

.card-header.registry {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.card-header.native {
  background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
}

.header-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.card-header h2 {
  margin: 0;
  font-size: 16px;
  color: #fff;
  font-weight: 500;
}

.header-desc {
  margin: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.8);
}

.badge {
  padding: 4px 10px;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 12px;
  font-size: 12px;
  color: #fff;
}

.card-body {
  padding: 20px;
}

.input-group {
  margin-bottom: 16px;
}

.input-group label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  color: #a0a0a0;
}

.input-group input {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid #333;
  border-radius: 6px;
  background: #0f0f23;
  color: #fff;
  font-size: 14px;
  transition: border-color 0.2s;
}

.input-group input:focus {
  outline: none;
  border-color: #667eea;
}

.input-group.placeholder .placeholder-text {
  padding: 10px 14px;
  color: #666;
  font-size: 14px;
  border: 1px solid transparent;
}

.btn {
  width: 100%;
  padding: 12px 16px;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  margin-bottom: 16px;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.result {
  padding: 14px;
  border-radius: 6px;
  margin-bottom: 16px;
  font-size: 13px;
}

.result.success {
  background: rgba(72, 187, 120, 0.15);
  border: 1px solid rgba(72, 187, 120, 0.3);
}

.result.error {
  background: rgba(245, 101, 101, 0.15);
  border: 1px solid rgba(245, 101, 101, 0.3);
}

.result-status {
  font-weight: 500;
  margin-bottom: 6px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.result.success .result-status {
  color: #48bb78;
}

.result.error .result-status {
  color: #f56565;
}

.time {
  font-weight: normal;
  font-size: 12px;
  color: #a0a0a0;
}

.cache-tag {
  font-weight: normal;
  font-size: 11px;
  padding: 2px 8px;
  background: #38a169;
  color: #fff;
  border-radius: 10px;
}

.result-path {
  color: #a0a0a0;
  word-break: break-all;
}

.result-error {
  color: #f56565;
}

.quick-apps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.quick-label {
  font-size: 13px;
  color: #666;
}

.quick-tag {
  padding: 4px 12px;
  background: #2d3748;
  border-radius: 14px;
  font-size: 12px;
  color: #a0a0a0;
  cursor: pointer;
  transition: all 0.2s;
}

.quick-tag:hover {
  background: #4a5568;
  color: #fff;
}
</style>
