// Image Downloader Enhanced - Settings Page Script
// 处理详细设置页面的交互逻辑

class SettingsManager {
    constructor() {
        this.config = {};
        this.stats = {};
        this.history = [];
        
        this.init();
    }

    async init() {
        // 加载配置和统计信息
        await this.loadConfig();
        await this.loadStats();
        await this.loadHistory();
        
        // 设置事件监听器
        this.setupEventListeners();
        
        // 更新UI
        this.updateUI();
    }

    async loadConfig() {
        try {
            const response = await this.sendMessage({ action: 'getConfig' });
            if (response.success) {
                this.config = response.config;
            }
        } catch (error) {
            console.error('Failed to load config:', error);
            this.showNotification('加载配置失败', 'error');
        }
    }

    async loadStats() {
        try {
            const result = await chrome.storage.local.get([
                'totalDownloads',
                'todayDownloads',
                'weekDownloads',
                'monthDownloads'
            ]);
            
            this.stats = {
                totalDownloads: result.totalDownloads || 0,
                todayDownloads: result.todayDownloads || 0,
                weekDownloads: result.weekDownloads || 0,
                monthDownloads: result.monthDownloads || 0
            };
        } catch (error) {
            console.error('Failed to load stats:', error);
        }
    }

    async loadHistory() {
        try {
            const result = await chrome.storage.local.get(['downloadHistory']);
            this.history = result.downloadHistory || [];
        } catch (error) {
            console.error('Failed to load history:', error);
        }
    }

    setupEventListeners() {
        // Tab切换功能
        this.setupTabNavigation();

        // 保存设置按钮
        document.getElementById('saveSettings').addEventListener('click', () => {
            this.saveSettings();
        });

        // 重置设置按钮
        document.getElementById('resetSettings').addEventListener('click', () => {
            this.resetSettings();
        });

        // 导出设置按钮
        document.getElementById('exportSettings').addEventListener('click', () => {
            this.exportSettings();
        });

        // 导入设置按钮
        document.getElementById('importSettings').addEventListener('click', () => {
            this.importSettings();
        });

        // 清除统计按钮
        document.getElementById('clearStats').addEventListener('click', () => {
            this.clearStats();
        });

        // 导出统计按钮
        document.getElementById('exportStats').addEventListener('click', () => {
            this.exportStats();
        });

        // 刷新历史按钮
        document.getElementById('refreshHistory').addEventListener('click', () => {
            this.loadHistory().then(() => this.updateHistoryUI());
        });

        // 清除历史按钮
        document.getElementById('clearHistory').addEventListener('click', () => {
            this.clearHistory();
        });

        // 预设按钮
        document.querySelectorAll('.preset-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.applyPreset(e.target.dataset.preset);
            });
        });

        // 表单变化监听
        this.setupFormListeners();
    }

    setupTabNavigation() {
        const tabButtons = document.querySelectorAll('.tab-btn');
        const tabContents = document.querySelectorAll('.tab-content');

        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                const targetTab = button.dataset.tab;

                // 移除所有活动状态
                tabButtons.forEach(btn => btn.classList.remove('active'));
                tabContents.forEach(content => content.classList.remove('active'));

                // 添加活动状态
                button.classList.add('active');
                document.getElementById(targetTab).classList.add('active');
            });
        });
    }

    setupFormListeners() {
        const formElements = [
            'enabled', 'minWidth', 'downloadPath', 'fileNameTemplate',
            'supportedDomains', 'buttonPosition',
            'buttonSize', 'buttonStyle', 'showPreview', 'compressionEnabled',
            'tinypngApiKey', 'compressionQuality'
        ];

        formElements.forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener('change', () => {
                    this.updateConfigFromForm();
                });
            }
        });
    }

    updateConfigFromForm() {
        this.config = {
            ...this.config,
            enabled: document.getElementById('enabled').checked,
            minWidth: parseInt(document.getElementById('minWidth').value) || 200,
            downloadPath: document.getElementById('downloadPath').value.trim(),
            fileNameTemplate: document.getElementById('fileNameTemplate').value.trim(),
            supportedDomains: document.getElementById('supportedDomains').value
                .split('\n')
                .map(domain => domain.trim())
                .filter(domain => domain.length > 0),
            buttonPosition: document.getElementById('buttonPosition').value,
            buttonSize: document.getElementById('buttonSize').value,
            buttonStyle: document.getElementById('buttonStyle').value,
            showPreview: document.getElementById('showPreview').checked,
            compressionEnabled: document.getElementById('compressionEnabled').checked,
            tinypngApiKey: document.getElementById('tinypngApiKey').value.trim(),
            compressionQuality: document.getElementById('compressionQuality').value
        };
    }

    updateUI() {
        // 更新表单值
        document.getElementById('enabled').checked = this.config.enabled;
        document.getElementById('minWidth').value = this.config.minWidth;
        document.getElementById('downloadPath').value = this.config.downloadPath;
        document.getElementById('fileNameTemplate').value = this.config.fileNameTemplate;
        document.getElementById('supportedDomains').value = this.config.supportedDomains.join('\n');
        document.getElementById('buttonPosition').value = this.config.buttonPosition || 'top-right';
        document.getElementById('buttonSize').value = this.config.buttonSize || 'medium';
        document.getElementById('buttonStyle').value = this.config.buttonStyle || 'default';
        document.getElementById('showPreview').checked = this.config.showPreview || false;
        document.getElementById('compressionEnabled').checked = this.config.compressionEnabled !== false;
        document.getElementById('tinypngApiKey').value = this.config.tinypngApiKey || '';
        document.getElementById('compressionQuality').value = this.config.compressionQuality || 'high';

        // 更新统计信息
        this.updateStatsUI();

        // 更新历史记录
        this.updateHistoryUI();
    }

    updateStatsUI() {
        document.getElementById('totalDownloads').textContent = this.stats.totalDownloads;
        document.getElementById('todayDownloads').textContent = this.stats.todayDownloads;
        document.getElementById('weekDownloads').textContent = this.stats.weekDownloads;
        document.getElementById('monthDownloads').textContent = this.stats.monthDownloads;
    }

    updateHistoryUI() {
        const historyList = document.getElementById('historyList');
        
        if (this.history.length === 0) {
            historyList.innerHTML = '<div class="history-empty">暂无下载记录</div>';
            return;
        }

        historyList.innerHTML = this.history.map(item => `
            <div class="history-item">
                <img src="${item.preview || 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjYwIiBoZWlnaHQ9IjYwIiBmaWxsPSIjRjVGNUY1Ii8+CjxwYXRoIGQ9Ik0yMCAyMEg0MFY0MEgyMFYyMFoiIGZpbGw9IiNEOUQ5RDkiLz4KPC9zdmc+'}" 
                     alt="Preview" class="history-preview">
                <div class="history-info">
                    <div class="history-filename">${item.filename}</div>
                    <div class="history-details">
                        ${item.size} | ${item.date} | ${item.domain}
                    </div>
                </div>
                <div class="history-actions">
                    <button class="history-btn" onclick="settingsManager.openFile('${item.filename}')">打开</button>
                    <button class="history-btn danger" onclick="settingsManager.removeFromHistory('${item.id}')">删除</button>
                </div>
            </div>
        `).join('');
    }

    async saveSettings() {
        try {
            this.updateConfigFromForm();
            
            // 验证配置
            this.validateConfig(this.config);

            // 保存配置
            const response = await this.sendMessage({ 
                action: 'saveConfig', 
                config: this.config 
            });

            if (response.success) {
                this.showNotification('设置保存成功！', 'success');
            } else {
                throw new Error(response.error || '保存失败');
            }

        } catch (error) {
            console.error('Save settings error:', error);
            this.showNotification('保存失败: ' + error.message, 'error');
        }
    }

    validateConfig(config) {
        if (config.minWidth < 50 || config.minWidth > 2000) {
            throw new Error('最小图片宽度必须在50-2000像素之间');
        }

        if (!config.fileNameTemplate) {
            throw new Error('文件名模板不能为空');
        }

        if (config.supportedDomains.length === 0) {
            throw new Error('至少需要添加一个支持的域名');
        }
    }

    async resetSettings() {
        if (confirm('确定要重置为默认设置吗？这将清除所有自定义配置。')) {
            try {
                const defaultConfig = {
                    minWidth: 200,
                    enabled: true,
                    downloadPath: 'images',
                    fileNameTemplate: 'image_{timestamp}',
                    supportedDomains: ['*'],
                    buttonPosition: 'top-right',
                    buttonSize: 'medium',
                    buttonStyle: 'default',
                    showPreview: false,
                    compressionEnabled: true,
                    tinypngApiKey: '',
                    compressionQuality: 'high'
                };

                const response = await this.sendMessage({ 
                    action: 'saveConfig', 
                    config: defaultConfig 
                });

                if (response.success) {
                    this.config = defaultConfig;
                    this.updateUI();
                    this.showNotification('设置已重置为默认值', 'success');
                } else {
                    throw new Error(response.error || '重置失败');
                }

            } catch (error) {
                console.error('Reset settings error:', error);
                this.showNotification('重置失败: ' + error.message, 'error');
            }
        }
    }

    applyPreset(presetType) {
        const presets = {
            'all-websites': ['*'],
            'ai-platforms': [
                'doubao.com',
                'jimeng.com',
                'chatgpt.com',
                'claude.ai',
                'openai.com',
                'midjourney.com',
                'stability.ai'
            ],
            'all-platforms': [
                'doubao.com',
                'jimeng.com',
                'baidu.com',
                'chatgpt.com',
                'claude.ai',
                'openai.com',
                'midjourney.com',
                'stability.ai',
                'runwayml.com',
                'leonardo.ai'
            ],
            'custom': []
        };

        if (presets[presetType]) {
            document.getElementById('supportedDomains').value = presets[presetType].join('\n');
            this.updateConfigFromForm();
        }

        // 更新按钮状态
        document.querySelectorAll('.preset-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-preset="${presetType}"]`).classList.add('active');
    }

    exportSettings() {
        try {
            const settingsData = {
                config: this.config,
                stats: this.stats,
                exportDate: new Date().toISOString(),
                version: '1.0.0'
            };

            const dataStr = JSON.stringify(settingsData, null, 2);
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            
            const link = document.createElement('a');
            link.href = URL.createObjectURL(dataBlob);
            link.download = `image-downloader-settings-${Date.now()}.json`;
            link.click();

            this.showNotification('设置导出成功！', 'success');
        } catch (error) {
            console.error('Export settings error:', error);
            this.showNotification('导出失败: ' + error.message, 'error');
        }
    }

    importSettings() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        
        input.onchange = async (e) => {
            try {
                const file = e.target.files[0];
                if (!file) return;

                const text = await file.text();
                const settingsData = JSON.parse(text);

                if (settingsData.config) {
                    this.config = { ...this.config, ...settingsData.config };
                    this.updateUI();
                    this.showNotification('设置导入成功！', 'success');
                } else {
                    throw new Error('无效的配置文件');
                }
            } catch (error) {
                console.error('Import settings error:', error);
                this.showNotification('导入失败: ' + error.message, 'error');
            }
        };

        input.click();
    }

    async clearStats() {
        if (confirm('确定要清除所有统计信息吗？此操作不可恢复。')) {
            try {
                const response = await this.sendMessage({ action: 'clearStats' });
                
                if (response.success) {
                    this.stats = {
                        totalDownloads: 0,
                        todayDownloads: 0,
                        weekDownloads: 0,
                        monthDownloads: 0
                    };

                    this.updateStatsUI();
                    this.showNotification('统计信息已清除', 'success');
                } else {
                    throw new Error(response.error || '清除失败');
                }
            } catch (error) {
                console.error('Clear stats error:', error);
                this.showNotification('清除失败: ' + error.message, 'error');
            }
        }
    }

    exportStats() {
        try {
            const statsData = {
                ...this.stats,
                exportDate: new Date().toISOString(),
                history: this.history
            };

            const dataStr = JSON.stringify(statsData, null, 2);
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            
            const link = document.createElement('a');
            link.href = URL.createObjectURL(dataBlob);
            link.download = `image-downloader-stats-${Date.now()}.json`;
            link.click();

            this.showNotification('统计信息导出成功！', 'success');
        } catch (error) {
            console.error('Export stats error:', error);
            this.showNotification('导出失败: ' + error.message, 'error');
        }
    }

    async clearHistory() {
        if (confirm('确定要清除所有下载历史吗？此操作不可恢复。')) {
            try {
                await chrome.storage.local.set({ downloadHistory: [] });
                this.history = [];
                this.updateHistoryUI();
                this.showNotification('下载历史已清除', 'success');
            } catch (error) {
                console.error('Clear history error:', error);
                this.showNotification('清除失败: ' + error.message, 'error');
            }
        }
    }

    async removeFromHistory(id) {
        try {
            this.history = this.history.filter(item => item.id !== id);
            await chrome.storage.local.set({ downloadHistory: this.history });
            this.updateHistoryUI();
            this.showNotification('记录已删除', 'success');
        } catch (error) {
            console.error('Remove from history error:', error);
            this.showNotification('删除失败: ' + error.message, 'error');
        }
    }

    openFile(filename) {
        // 尝试打开下载的文件
        chrome.downloads.search({ filename: filename }, (results) => {
            if (results.length > 0) {
                chrome.downloads.open(results[0].id);
            } else {
                this.showNotification('文件未找到', 'error');
            }
        });
    }

    sendMessage(message) {
        return new Promise((resolve) => {
            chrome.runtime.sendMessage(message, (response) => {
                if (chrome.runtime.lastError) {
                    resolve({ success: false, error: chrome.runtime.lastError.message });
                } else {
                    resolve(response || { success: false, error: 'No response' });
                }
            });
        });
    }

    showNotification(message, type = 'info') {
        // 创建通知元素
        const notification = document.createElement('div');
        notification.textContent = message;
        notification.className = 'notification';
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 20px;
            background: ${type === 'success' ? '#28a745' : type === 'error' ? '#dc3545' : '#17a2b8'};
            color: white;
            border-radius: 6px;
            z-index: 10000;
            font-size: 14px;
            font-weight: 500;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            animation: slideIn 0.3s ease;
        `;

        // 添加动画样式
        if (!document.querySelector('#notification-styles')) {
            const style = document.createElement('style');
            style.id = 'notification-styles';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
            `;
            document.head.appendChild(style);
        }

        document.body.appendChild(notification);

        // 3秒后自动移除
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    window.settingsManager = new SettingsManager();
});
