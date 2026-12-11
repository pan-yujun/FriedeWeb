// 顺序加载测试文件，避免在受限环境中依赖测试运行器的子进程隔离。
import './core.test.js';
import './feeds.test.js';
