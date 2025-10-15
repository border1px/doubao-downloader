// Image Downloader Enhanced - Popup Script
// 处理弹窗界面的交互逻辑

class PopupManager {
    constructor() {
        this.config = {};
        this.stats = {
            totalDownloads: 0,
            todayDownloads: 0
        };
        
        this.init();
    }

    async init() {
        // 加载配置和统计信息
        await this.loadConfig();
        await this.loadStats();
        
        // 设置事件监听器
        this.setupEventListeners();
        
        // 更新UI
        this.updateUI();
        
        // 检查当前页面状态
        this.checkPageStatus();
    }

    async loadConfig() {
        try {
            const response = await this.sendMessage({ action: 'getConfig' });
            if (response && response.success) {
                this.config = response.config;
            } else {
                // 如果获取配置失败，使用默认配置
                this.config = {
                    minWidth: 200,
                    enabled: true,
                    downloadPath: 'images',
                    fileNameTemplate: 'image_{timestamp}',
                    supportedDomains: ['*'], // 默认支持所有网站
                    compressionEnabled: true, // 默认开启压缩
                    tinypngApiKey: '', // 空的API密钥
                    compressionQuality: 'high' // 默认高质量压缩
                };
            }
        } catch (error) {
            console.error('Failed to load config:', error);
            // 使用默认配置
            this.config = {
                minWidth: 200,
                enabled: true,
                downloadPath: 'images',
                fileNameTemplate: 'image_{timestamp}',
                supportedDomains: ['*'], // 默认支持所有网站
                compressionEnabled: true, // 默认开启压缩
                tinypngApiKey: '', // 空的API密钥
                compressionQuality: 'high' // 默认高质量压缩
            };
        }
    }

    async loadStats() {
        try {
            const result = await chrome.storage.local.get(['totalDownloads', 'todayDownloads']);
            this.stats = {
                totalDownloads: result.totalDownloads || 0,
                todayDownloads: result.todayDownloads || 0
            };
        } catch (error) {
            console.error('Failed to load stats:', error);
        }
    }

    setupEventListeners() {
        // 保存配置按钮
        document.getElementById('saveConfig').addEventListener('click', () => {
            this.saveConfig();
        });

        // 重置配置按钮
        document.getElementById('resetConfig').addEventListener('click', () => {
            this.resetConfig();
        });

        // 打开详细设置按钮
        document.getElementById('openSettings').addEventListener('click', () => {
            this.openSettingsPage();
        });

        // 启用开关
        document.getElementById('enabledToggle').addEventListener('change', (e) => {
            this.config.enabled = e.target.checked;
            this.updateStatusIndicator();
        });

        // 最小宽度输入
        document.getElementById('minWidth').addEventListener('change', (e) => {
            this.config.minWidth = parseInt(e.target.value) || 200;
        });

        // 下载路径输入
        document.getElementById('downloadPath').addEventListener('change', (e) => {
            this.config.downloadPath = e.target.value;
        });

        // 文件名模板输入
        document.getElementById('fileNameTemplate').addEventListener('change', (e) => {
            this.config.fileNameTemplate = e.target.value;
        });

        // 支持域名输入
        document.getElementById('supportedDomains').addEventListener('change', (e) => {
            this.config.supportedDomains = e.target.value
                .split('\n')
                .map(domain => domain.trim())
                .filter(domain => domain.length > 0);
        });
    }

    updateUI() {
        // 更新表单值
        document.getElementById('enabledToggle').checked = this.config.enabled;
        document.getElementById('minWidth').value = this.config.minWidth;
        document.getElementById('downloadPath').value = this.config.downloadPath;
        document.getElementById('fileNameTemplate').value = this.config.fileNameTemplate;
        document.getElementById('supportedDomains').value = this.config.supportedDomains.join('\n');

        // 更新统计信息
        document.getElementById('totalDownloads').textContent = this.stats.totalDownloads;
        document.getElementById('todayDownloads').textContent = this.stats.todayDownloads;

        // 更新状态指示器
        this.updateStatusIndicator();
    }

    updateStatusIndicator() {
        const indicator = document.getElementById('statusIndicator');
        const dot = indicator.querySelector('.status-dot');
        const text = indicator.querySelector('.status-text');

        if (this.config.enabled) {
            indicator.style.borderLeftColor = '#28a745';
            dot.style.background = '#28a745';
            text.textContent = '插件已启用';
            text.style.color = '#28a745';
        } else {
            indicator.style.borderLeftColor = '#dc3545';
            dot.style.background = '#dc3545';
            text.textContent = '插件已禁用';
            text.style.color = '#dc3545';
        }
    }

    async saveConfig() {
        try {
            // 收集表单数据
            const config = {
                enabled: document.getElementById('enabledToggle').checked,
                minWidth: parseInt(document.getElementById('minWidth').value) || 200,
                downloadPath: document.getElementById('downloadPath').value.trim(),
                fileNameTemplate: document.getElementById('fileNameTemplate').value.trim(),
                supportedDomains: document.getElementById('supportedDomains').value
                    .split('\n')
                    .map(domain => domain.trim())
                    .filter(domain => domain.length > 0)
            };

            // 验证配置
            this.validateConfig(config);

            // 保存配置
            const response = await this.sendMessage({ 
                action: 'saveConfig', 
                config: config 
            });

            if (response.success) {
                this.config = config;
                this.showNotification('配置保存成功！', 'success');
            } else {
                throw new Error(response.error || '保存失败');
            }

        } catch (error) {
            console.error('Save config error:', error);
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

    async resetConfig() {
        if (confirm('确定要重置为默认配置吗？')) {
            try {
                const defaultConfig = {
                    minWidth: 200,
                    enabled: true,
                    downloadPath: 'images',
                    fileNameTemplate: 'image_{timestamp}',
                    supportedDomains: ['*'], // 默认支持所有网站
                    compressionEnabled: true, // 默认开启压缩
                    tinypngApiKey: '', // 空的API密钥
                    compressionQuality: 'high' // 默认高质量压缩
                };

                const response = await this.sendMessage({ 
                    action: 'saveConfig', 
                    config: defaultConfig 
                });

                if (response.success) {
                    this.config = defaultConfig;
                    this.updateUI();
                    this.showNotification('配置已重置为默认值', 'success');
                } else {
                    throw new Error(response.error || '重置失败');
                }

            } catch (error) {
                console.error('Reset config error:', error);
                this.showNotification('重置失败: ' + error.message, 'error');
            }
        }
    }

    openSettingsPage() {
        chrome.tabs.create({
            url: chrome.runtime.getURL('settings.html')
        });
    }

    async checkPageStatus() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            if (tab && tab.url) {
                const hostname = new URL(tab.url).hostname;
                const isSupported = this.config.supportedDomains.some(domain => 
                    hostname.includes(domain)
                );

                const statusText = document.querySelector('.status-text');
                if (isSupported) {
                    statusText.textContent = `当前页面支持 (${hostname})`;
                } else {
                    statusText.textContent = `当前页面不支持 (${hostname})`;
                }
            }
        } catch (error) {
            console.error('Check page status error:', error);
        }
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
    new PopupManager();
});
