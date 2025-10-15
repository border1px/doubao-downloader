// Image Downloader Enhanced - Background Script
// 处理图片下载逻辑

class BackgroundService {
    constructor() {
        this.init();
    }

    init() {
        // 监听来自content script的消息
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            this.handleMessage(request, sender, sendResponse);
            return true; // 保持消息通道开放
        });

        // 监听安装事件
        chrome.runtime.onInstalled.addListener((details) => {
            this.handleInstall(details);
        });
    }

    async handleMessage(request, sender, sendResponse) {
        try {
            switch (request.action) {
                case 'downloadImage':
                    await this.downloadImage(request, sendResponse);
                    break;
                case 'getConfig':
                    await this.getConfig(sendResponse);
                    break;
                case 'saveConfig':
                    await this.saveConfig(request.config, sendResponse);
                    break;
                case 'clearStats':
                    await this.clearStats(sendResponse);
                    break;
                default:
                    sendResponse({ success: false, error: 'Unknown action' });
            }
        } catch (error) {
            console.error('Background script error:', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    async downloadImage(request, sendResponse) {
        try {
            const { url, filename, downloadPath } = request;
            
            // 验证URL
            if (!url || (!url.startsWith('http') && !url.startsWith('data:'))) {
                throw new Error('Invalid image URL');
            }

            // 获取配置
            const config = await this.getConfigSync();
            
            let imageData = null;
            let finalUrl = url;
            let compressionInfo = null;

            // 如果启用了压缩且有API密钥
            if (config.compressionEnabled && config.tinypngApiKey) {
                try {
                    // 获取图片数据
                    const response = await fetch(url);
                    if (!response.ok) {
                        throw new Error('Failed to fetch image');
                    }
                    
                    imageData = await response.arrayBuffer();
                    
                    // 压缩图片
                    const compressionResult = await this.compressImage(imageData, config.tinypngApiKey);
                    
                    if (compressionResult.success) {
                        // 创建压缩后图片的Blob URL
                        const blob = new Blob([compressionResult.data]);
                        finalUrl = URL.createObjectURL(blob);
                        
                        compressionInfo = {
                            originalSize: compressionResult.originalSize,
                            compressedSize: compressionResult.compressedSize,
                            compressionCount: compressionResult.compressionCount,
                            compressionRatio: compressionResult.originalSize && compressionResult.compressedSize ? 
                                Math.round((1 - compressionResult.compressedSize / compressionResult.originalSize) * 100) : null
                        };
                        
                        console.log('Image compressed successfully:', compressionInfo);
                    } else {
                        console.warn('Compression failed, using original image:', compressionResult.error);
                    }
                } catch (error) {
                    console.warn('Compression process failed, using original image:', error.message);
                }
            }

            // 生成完整的文件名
            const fullFilename = this.generateFullFilename(filename, downloadPath);
            
            // 使用Chrome Downloads API下载图片
            const downloadId = await chrome.downloads.download({
                url: finalUrl,
                filename: fullFilename,
                saveAs: false // 不显示保存对话框
            });

            if (downloadId) {
                // 更新下载统计
                await this.updateDownloadStats();
                
                // 记录下载历史
                await this.recordDownloadHistory({
                    url: url,
                    filename: fullFilename,
                    downloadId: downloadId,
                    timestamp: Date.now(),
                    compressionInfo: compressionInfo
                });
                
                sendResponse({ 
                    success: true, 
                    downloadId: downloadId,
                    compressionInfo: compressionInfo
                });
            } else {
                throw new Error('Download failed');
            }

        } catch (error) {
            console.error('Download error:', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    generateFullFilename(filename, downloadPath) {
        // 如果downloadPath为空，直接使用filename
        if (!downloadPath || downloadPath.trim() === '') {
            return filename;
        }
        
        // 确保路径格式正确
        let path = downloadPath.trim();
        if (!path.endsWith('/') && !path.endsWith('\\')) {
            path += '/';
        }
        
        // 替换路径分隔符为系统默认
        path = path.replace(/\//g, '\\');
        
        return path + filename;
    }

    async updateDownloadStats() {
        try {
            const now = new Date();
            const today = now.toDateString();
            const currentMonth = now.toISOString().substring(0, 7); // YYYY-MM
            
            // 计算本周开始日期
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - now.getDay());
            const weekStartStr = weekStart.toDateString();

            const result = await chrome.storage.local.get([
                'totalDownloads',
                'todayDownloads',
                'weekDownloads',
                'monthDownloads',
                'lastDownloadDate',
                'lastWeekStart',
                'lastMonth'
            ]);

            // 更新总下载数
            const totalDownloads = (result.totalDownloads || 0) + 1;
            
            // 更新今日下载数
            let todayDownloads = 1;
            if (result.lastDownloadDate === today) {
                todayDownloads = (result.todayDownloads || 0) + 1;
            }
            
            // 更新本周下载数
            let weekDownloads = 1;
            if (result.lastWeekStart === weekStartStr) {
                weekDownloads = (result.weekDownloads || 0) + 1;
            }
            
            // 更新本月下载数
            let monthDownloads = 1;
            if (result.lastMonth === currentMonth) {
                monthDownloads = (result.monthDownloads || 0) + 1;
            }

            const stats = {
                totalDownloads: totalDownloads,
                todayDownloads: todayDownloads,
                weekDownloads: weekDownloads,
                monthDownloads: monthDownloads,
                lastDownloadDate: today,
                lastWeekStart: weekStartStr,
                lastMonth: currentMonth
            };

            await chrome.storage.local.set(stats);
            console.log('Download stats updated:', stats);
        } catch (error) {
            console.error('Failed to update download stats:', error);
        }
    }

    async recordDownloadHistory(downloadInfo) {
        try {
            const result = await chrome.storage.local.get(['downloadHistory']);
            const history = result.downloadHistory || [];
            
            // 安全地获取域名
            let domain = 'Unknown';
            try {
                if (downloadInfo.url.startsWith('http')) {
                    domain = new URL(downloadInfo.url).hostname;
                } else if (downloadInfo.url.startsWith('data:')) {
                    domain = 'Data URL';
                } else {
                    domain = 'Local';
                }
            } catch (e) {
                domain = 'Unknown';
            }
            
            const historyItem = {
                id: Date.now().toString(),
                url: downloadInfo.url,
                filename: downloadInfo.filename,
                downloadId: downloadInfo.downloadId,
                timestamp: downloadInfo.timestamp,
                date: new Date(downloadInfo.timestamp).toLocaleString('zh-CN'),
                domain: domain,
                size: 'Unknown', // Chrome API doesn't provide size info
                preview: downloadInfo.url // Use URL as preview
            };

            // 添加到历史记录开头，保持最新的在前面
            history.unshift(historyItem);
            
            // 限制历史记录数量（最多保存100条）
            if (history.length > 100) {
                history.splice(100);
            }

            await chrome.storage.local.set({ downloadHistory: history });
            console.log('Download history recorded:', historyItem);
        } catch (error) {
            console.error('Failed to record download history:', error);
        }
    }

    async getConfig(sendResponse) {
        try {
            const result = await chrome.storage.sync.get([
                'minWidth',
                'enabled',
                'downloadPath',
                'fileNameTemplate',
                'supportedDomains',
                'compressionEnabled',
                'tinypngApiKey',
                'compressionQuality'
            ]);
            
            // 设置默认值
            const config = {
                minWidth: result.minWidth || 200,
                enabled: result.enabled !== false, // 默认为true
                downloadPath: result.downloadPath || 'images',
                fileNameTemplate: result.fileNameTemplate || 'image_{timestamp}',
                supportedDomains: result.supportedDomains || ['*'], // 默认支持所有网站
                compressionEnabled: result.compressionEnabled !== false, // 默认开启压缩
                tinypngApiKey: result.tinypngApiKey || '', // TinyPNG API密钥
                compressionQuality: result.compressionQuality || 'high' // 压缩质量
            };
            
            if (sendResponse) {
                sendResponse({ success: true, config: config });
            }
        } catch (error) {
            console.error('Get config error:', error);
            if (sendResponse) {
                sendResponse({ success: false, error: error.message });
            }
        }
    }

    async saveConfig(config, sendResponse) {
        try {
            // 验证配置
            this.validateConfig(config);
            
            // 保存到Chrome存储
            await chrome.storage.sync.set(config);
            
            sendResponse({ success: true });
        } catch (error) {
            console.error('Save config error:', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    validateConfig(config) {
        if (config.minWidth !== undefined) {
            if (typeof config.minWidth !== 'number' || config.minWidth < 0) {
                throw new Error('minWidth must be a positive number');
            }
        }
        
        if (config.enabled !== undefined) {
            if (typeof config.enabled !== 'boolean') {
                throw new Error('enabled must be a boolean');
            }
        }
        
        if (config.downloadPath !== undefined) {
            if (typeof config.downloadPath !== 'string') {
                throw new Error('downloadPath must be a string');
            }
        }
        
        if (config.fileNameTemplate !== undefined) {
            if (typeof config.fileNameTemplate !== 'string') {
                throw new Error('fileNameTemplate must be a string');
            }
        }
        
        if (config.supportedDomains !== undefined) {
            if (!Array.isArray(config.supportedDomains)) {
                throw new Error('supportedDomains must be an array');
            }
        }
    }

    async getConfigSync() {
        const result = await chrome.storage.sync.get([
            'minWidth',
            'enabled',
            'downloadPath',
            'fileNameTemplate',
            'supportedDomains',
            'compressionEnabled',
            'tinypngApiKey',
            'compressionQuality'
        ]);
        
        return {
            minWidth: result.minWidth || 200,
            enabled: result.enabled !== false,
            downloadPath: result.downloadPath || 'images',
            fileNameTemplate: result.fileNameTemplate || 'image_{timestamp}',
            supportedDomains: result.supportedDomains || ['*'],
            compressionEnabled: result.compressionEnabled !== false,
            tinypngApiKey: result.tinypngApiKey || '',
            compressionQuality: result.compressionQuality || 'high'
        };
    }

    async compressImage(imageData, apiKey) {
        try {
            // 根据TinyPNG API文档，使用HTTP Basic Auth
            const auth = btoa(`api:${apiKey}`);
            
            // 上传图片进行压缩
            const uploadResponse = await fetch('https://api.tinify.com/shrink', {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${auth}`,
                    'Content-Type': 'application/octet-stream'
                },
                body: imageData
            });

            if (!uploadResponse.ok) {
                const errorData = await uploadResponse.json();
                throw new Error(`TinyPNG API error: ${errorData.message || 'Unknown error'}`);
            }

            // 获取压缩后的图片URL
            const location = uploadResponse.headers.get('Location');
            if (!location) {
                throw new Error('No compression location returned');
            }

            // 下载压缩后的图片
            const downloadResponse = await fetch(location, {
                method: 'GET',
                headers: {
                    'Authorization': `Basic ${auth}`
                }
            });

            if (!downloadResponse.ok) {
                throw new Error('Failed to download compressed image');
            }

            const compressedData = await downloadResponse.arrayBuffer();
            
            // 获取压缩统计信息
            const compressionCount = uploadResponse.headers.get('Compression-Count');
            const originalSize = uploadResponse.headers.get('Input-Size');
            const compressedSize = downloadResponse.headers.get('Content-Length');
            
            return {
                success: true,
                data: compressedData,
                originalSize: originalSize ? parseInt(originalSize) : null,
                compressedSize: compressedSize ? parseInt(compressedSize) : null,
                compressionCount: compressionCount ? parseInt(compressionCount) : null
            };

        } catch (error) {
            console.error('Image compression failed:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async clearStats(sendResponse) {
        try {
            await chrome.storage.local.set({
                totalDownloads: 0,
                todayDownloads: 0,
                weekDownloads: 0,
                monthDownloads: 0,
                lastDownloadDate: null,
                lastWeekStart: null,
                lastMonth: null
            });
            
            sendResponse({ success: true });
        } catch (error) {
            console.error('Failed to clear stats:', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    async handleInstall(details) {
        if (details.reason === 'install') {
            // 首次安装时设置默认配置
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
            
            try {
                await chrome.storage.sync.set(defaultConfig);
                console.log('Default configuration set');
            } catch (error) {
                console.error('Failed to set default configuration:', error);
            }
        }
    }
}

// 初始化后台服务
const backgroundService = new BackgroundService();
