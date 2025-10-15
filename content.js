// Image Downloader Enhanced - Content Script
// 在页面中检测图片并添加下载按钮

class ImageDownloader {
  constructor() {
      this.config = {
          minWidth: 200,
          enabled: true,
          downloadPath: 'images',
          fileNameTemplate: 'image_{timestamp}',
          supportedDomains: ['*']
      };

      this.downloadButtons = new Map();
      this.observer = null;

      this.init();
  }

  async init() {
      await this.loadConfig();
      this.startImageObserver();

      chrome.storage.onChanged.addListener((changes, namespace) => {
          if (namespace === 'sync' || namespace === 'local') {
              this.loadConfig().then(() => {
                  this.updateAllButtons();
              });
          }
      });
  }

  async loadConfig() {
      return new Promise((resolve) => {
          chrome.storage.sync.get([
              'minWidth',
              'enabled',
              'downloadPath',
              'fileNameTemplate',
              'supportedDomains'
          ], (result) => {
              this.config = {
                  ...this.config,
                  ...result
              };
              resolve();
          });
      });
  }

  startImageObserver() {
      this.observer = new MutationObserver((mutations) => {
          mutations.forEach((mutation) => {
              if (mutation.type === 'childList') {
                  mutation.addedNodes.forEach((node) => {
                      if (node.nodeType === Node.ELEMENT_NODE) {
                          // 延迟处理，避免干扰页面的DOM操作
                          setTimeout(() => {
                              this.processImagesInNode(node);
                          }, 100);
                      }
                  });
              }
          });
      });

      this.observer.observe(document.body, {
          childList: true,
          subtree: true
      });

      // 延迟初始处理，确保页面完全加载
      setTimeout(() => {
          this.processImagesInNode(document.body);
      }, 500);
  }

  processImagesInNode(node) {
      if (!this.config.enabled) return;
      const images = node.querySelectorAll ? node.querySelectorAll('img') : [];
      images.forEach(img => this.processImage(img));
  }

  processImage(img) {
      if (this.downloadButtons.has(img)) return; // 用 Map 判断，不污染 img.dataset

      // 只在支持域名生效
      if (!this.isSupportedDomain()) return;

      // 检查图片是否已经加载完成，避免干扰懒加载
      if (img.complete && img.naturalWidth > 0) {
          this.checkAndAddButton(img);
      } else {
          // 使用更安全的事件监听方式，避免干扰原有的事件处理
          const handleLoad = () => {
              this.checkAndAddButton(img);
              img.removeEventListener('load', handleLoad);
              img.removeEventListener('error', handleError);
          };
          const handleError = () => {
              img.removeEventListener('load', handleLoad);
              img.removeEventListener('error', handleError);
          };
          
          img.addEventListener('load', handleLoad, { once: true });
          img.addEventListener('error', handleError, { once: true });
      }
  }

  checkAndAddButton(img) {
      // 更安全的图片尺寸检测，避免干扰懒加载
      let imageWidth = 0;
      
      if (img.naturalWidth > 0) {
          imageWidth = img.naturalWidth;
      } else if (img.clientWidth > 0) {
          imageWidth = img.clientWidth;
      } else if (img.width > 0) {
          imageWidth = img.width;
      }
      
      // 如果图片尺寸太小，不添加按钮
      if (imageWidth < this.config.minWidth) return;
      
      // 检查图片是否有有效的src
      if (!img.src || img.src.startsWith('data:image/svg+xml')) {
          return;
      }
      
      this.addDownloadButton(img);
  }

  isSupportedDomain() {
      const hostname = window.location.hostname;
      const protocol = window.location.protocol;
      
      // 本地文件或localhost总是支持
      if (protocol === 'file:' || hostname === 'localhost' || hostname === '127.0.0.1') {
          return true;
      }
      
      // 检查是否支持所有网站（通配符）
      if (this.config.supportedDomains.includes('*')) {
          return true;
      }
      
      // 检查具体域名匹配
      return this.config.supportedDomains.some(domain => hostname.includes(domain));
  }

  addDownloadButton(img) {
      const parent = img.parentNode;
      if (!parent) return;

      // 父容器必须 relative
      if (getComputedStyle(parent).position === 'static') {
          parent.style.position = 'relative';
      }

      // 创建一个悬浮层
      const wrapper = document.createElement('div');
      wrapper.style.position = 'absolute';
      wrapper.style.top = '8px';
      wrapper.style.right = '8px';
      wrapper.style.zIndex = '1000';
      wrapper.style.display = 'none'; // 默认隐藏

      const downloadBtn = document.createElement('button');
      downloadBtn.textContent = '⬇️';
      downloadBtn.title = '下载图片';
      downloadBtn.style.cssText = `
          width: 32px;
          height: 32px;
          background: rgba(0, 0, 0, 0.7);
          color: white;
          border: none;
          border-radius: 50%;
          cursor: pointer;
          font-size: 16px;
          transition: all 0.2s ease;
          box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      `;

      downloadBtn.addEventListener('mouseenter', () => {
          downloadBtn.style.background = 'rgba(0,0,0,0.9)';
          downloadBtn.style.transform = 'scale(1.1)';
      });
      downloadBtn.addEventListener('mouseleave', () => {
          downloadBtn.style.background = 'rgba(0,0,0,0.7)';
          downloadBtn.style.transform = 'scale(1)';
      });

      downloadBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.downloadImage(img);
      });

      wrapper.appendChild(downloadBtn);
      parent.appendChild(wrapper);

      parent.addEventListener('mouseenter', () => {
          wrapper.style.display = 'block';
      });
      parent.addEventListener('mouseleave', () => {
          wrapper.style.display = 'none';
      });

      this.downloadButtons.set(img, downloadBtn);
  }

  async downloadImage(img) {
      try {
          let imageUrl = img.src;
          if (imageUrl.startsWith('data:')) {
              this.downloadBase64Image(imageUrl, img);
              return;
          }
          chrome.runtime.sendMessage({
              action: 'downloadImage',
              url: imageUrl,
              filename: this.generateFilename(img),
              downloadPath: this.config.downloadPath
          }, (response) => {
              if (response && response.success) {
                  let message = '图片下载成功！';
                  if (response.compressionInfo) {
                      const { originalSize, compressedSize, compressionRatio } = response.compressionInfo;
                      if (originalSize && compressedSize && compressionRatio) {
                          message += `\n压缩率: ${compressionRatio}% (${this.formatFileSize(originalSize)} → ${this.formatFileSize(compressedSize)})`;
                      }
                  }
                  this.showNotification(message, 'success');
              } else {
                  this.showNotification('图片下载失败！', 'error');
              }
          });
      } catch (error) {
          console.error('下载图片时出错:', error);
          this.showNotification('下载失败: ' + error.message, 'error');
      }
  }

  downloadBase64Image(base64Data, img) {
      try {
          const link = document.createElement('a');
          link.href = base64Data;
          link.download = this.generateFilename(img);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          this.showNotification('图片下载成功！', 'success');
      } catch (error) {
          console.error('下载base64图片时出错:', error);
          this.showNotification('下载失败: ' + error.message, 'error');
      }
  }

  generateFilename(img) {
      const timestamp = Date.now();
      const extension = this.getImageExtension(img.src);
      let filename = this.config.fileNameTemplate
          .replace('{timestamp}', timestamp)
          .replace('{width}', img.naturalWidth)
          .replace('{height}', img.naturalHeight);
      if (!filename.includes('.')) {
          filename += extension;
      }
      return filename;
  }

  getImageExtension(src) {
      if (src.startsWith('data:')) {
          const match = src.match(/data:image\/([a-zA-Z]+);/);
          return match ? '.' + match[1] : '.png';
      }
      const match = src.match(/\.([a-zA-Z]+)(?:\?|$)/);
      return match ? '.' + match[1] : '.png';
  }

  updateAllButtons() {
      this.downloadButtons.forEach((btn, img) => {
          if (!this.config.enabled) {
              btn.style.display = 'none';
              return;
          }
          if (img.naturalWidth < this.config.minWidth) {
              btn.style.display = 'none';
          }
      });
  }

  showNotification(message, type = 'info') {
      const notification = document.createElement('div');
      notification.textContent = message;
      notification.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          padding: 12px 20px;
          background: ${type === 'success' ? '#4CAF50' : type === 'error' ? '#f44336' : '#2196F3'};
          color: white;
          border-radius: 4px;
          z-index: 10000;
          font-family: Arial, sans-serif;
          font-size: 14px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
          animation: slideIn 0.3s ease;
      `;

      const style = document.createElement('style');
      style.textContent = `
          @keyframes slideIn {
              from { transform: translateX(100%); opacity: 0; }
              to { transform: translateX(0); opacity: 1; }
          }
      `;
      document.head.appendChild(style);
      document.body.appendChild(notification);

      setTimeout(() => {
          if (notification.parentNode) notification.parentNode.removeChild(notification);
          if (style.parentNode) style.parentNode.removeChild(style);
      }, 3000);
  }

  formatFileSize(bytes) {
      if (bytes === 0) return '0 Bytes';
      const k = 1024;
      const sizes = ['Bytes', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  destroy() {
      if (this.observer) {
          this.observer.disconnect();
      }
      this.downloadButtons.clear();
  }
}

const imageDownloader = new ImageDownloader();

window.addEventListener('beforeunload', () => {
  imageDownloader.destroy();
});
