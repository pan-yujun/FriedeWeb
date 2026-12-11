const DEMO_DOUYIN_TITLES = [
  ['把一张照片变成会呼吸的夏天', '小满的取景框'],
  ['凌晨四点的城市，居然这么安静', '夜行胶片'],
  ['我用 AI 复原了外婆的老照片', '阿岚的片场'],
  ['挑战用一百元改造出租屋', '住进风里'],
  ['原来古人早就把浪漫写明白了', '一只竹简'],
  ['第一次拍到银河，手抖到不行', '山野观测站'],
  ['设计师的桌面，到底能有多乱', '桌面研究所'],
  ['十分钟搞定的夏日冰咖啡', '厨房小剧场'],
  ['当我把猫放进跑步机', '猫猫观察员'],
  ['毕业前，再走一遍这条小路', '校园慢镜头'],
];

export function getDouyinFallback() {
  return DEMO_DOUYIN_TITLES.map(([title, author], index) => ({
    rank: index + 1,
    title,
    author,
    cover: '',
    url: 'https://www.douyin.com/hot',
    playCount: null,
    diggCount: null,
    commentCount: null,
    hotWords: index % 3 === 0 ? 'AI创作,生活记录' : '生活,治愈',
    hotValue: null,
    demo: true,
  }));
}

export function getGithubFallback() {
  const projects = [
    {
      fullName: 'Significant-Gravitas/AutoGPT',
      description: '让每个人都能使用和构建的自主 AI 智能体平台。',
      stars: 182000,
      forks: 46000,
      language: 'Python',
      topics: ['ai', 'agents', 'llm'],
      avatar: '',
    },
    {
      fullName: 'ollama/ollama',
      description: '在本地一行命令运行 Llama、Gemma、Qwen 等大模型。',
      stars: 167000,
      forks: 14000,
      language: 'Go',
      topics: ['llm', 'local-ai', 'inference'],
      avatar: '',
    },
    {
      fullName: 'langgenius/dify',
      description: '面向生产环境的开源 LLM 应用开发平台。',
      stars: 142000,
      forks: 21000,
      language: 'TypeScript',
      topics: ['llm', 'rag', 'workflow'],
      avatar: '',
    },
    {
      fullName: 'huggingface/transformers',
      description: '覆盖文本、视觉、音频与多模态的预训练模型库。',
      stars: 141000,
      forks: 28000,
      language: 'Python',
      topics: ['transformers', 'nlp', 'deep-learning'],
      avatar: '',
    },
    {
      fullName: 'langchain-ai/langchain',
      description: '构建上下文感知推理应用的 LLM 编排框架。',
      stars: 124000,
      forks: 20000,
      language: 'Python',
      topics: ['llm', 'agents', 'rag'],
      avatar: '',
    },
    {
      fullName: 'open-webui/open-webui',
      description: '功能丰富、可离线运行的自托管 AI 对话界面。',
      stars: 112000,
      forks: 12000,
      language: 'Svelte',
      topics: ['llm', 'self-hosted', 'ui'],
      avatar: '',
    },
    {
      fullName: 'comfyanonymous/ComfyUI',
      description: '基于节点工作流的 Stable Diffusion 图形界面。',
      stars: 106000,
      forks: 11000,
      language: 'Python',
      topics: ['stable-diffusion', 'image-generation'],
      avatar: '',
    },
    {
      fullName: 'n8n-io/n8n',
      description: '带原生 AI 能力的可视化自动化工作流平台。',
      stars: 101000,
      forks: 30000,
      language: 'TypeScript',
      topics: ['automation', 'ai', 'workflow'],
      avatar: '',
    },
    {
      fullName: 'vllm-project/vllm',
      description: '高吞吐、低显存占用的 LLM 推理与服务引擎。',
      stars: 89000,
      forks: 12000,
      language: 'Python',
      topics: ['inference', 'llm', 'serving'],
      avatar: '',
    },
    {
      fullName: 'microsoft/autogen',
      description: '构建多智能体对话与协作应用的编程框架。',
      stars: 53000,
      forks: 8000,
      language: 'Python',
      topics: ['agents', 'multi-agent', 'llm'],
      avatar: '',
    },
  ];

  return projects
    .map((project, index) => ({
      rank: index + 1,
      name: project.fullName.split('/')[1],
      fullName: project.fullName,
      description: project.description,
      url: `https://github.com/${project.fullName}`,
      homepage: '',
      stars: project.stars,
      forks: project.forks,
      language: project.language,
      topics: project.topics,
      owner: project.fullName.split('/')[0],
      ownerAvatar: project.avatar,
      updatedAt: null,
      demo: true,
    }))
    .slice(0, 5);
}

const AI_FALLBACK_SOURCES = [
  ['OpenAI News', 'OpenAI 官方产品与研究动态', 'https://openai.com/news/', 'OpenAI'],
  ['Anthropic Research', 'Claude 与前沿模型安全研究', 'https://www.anthropic.com/research', 'Anthropic'],
  ['Google DeepMind Blog', 'Gemini 与前沿 AI 研究进展', 'https://deepmind.google/discover/blog/', 'DeepMind'],
  ['Hugging Face Blog', '开源模型、数据集与工具生态', 'https://huggingface.co/blog', 'Hugging Face'],
  ['机器之心', '人工智能产业与论文资讯', 'https://www.jiqizhixin.com/', '机器之心'],
  ['量子位', '追踪 AI 技术与产品前沿', 'https://www.qbitai.com/', '量子位'],
];

export function getAiNewsFallback() {
  return AI_FALLBACK_SOURCES.map(([title, summary, url, source], index) => ({
    id: `ai-fallback-${index + 1}`,
    title,
    url,
    source,
    summary,
    publishedAt: null,
    score: 0,
    demo: true,
  }));
}

export function getChillFallback() {
  return [
    ['OpenAI News', '官方博客', 'https://openai.com/news/', 'AI'],
    ['Hacker News', '技术社区热榜', 'https://news.ycombinator.com/', '社区'],
    ['少数派', '效率工具与数字生活', 'https://sspai.com/', '生活'],
    ['Solidot', '奇客的资讯与讨论', 'https://www.solidot.org/', '科技'],
  ].map(([title, summary, url, source], index) => ({
    id: `chill-fallback-${index + 1}`,
    title,
    url,
    source,
    summary,
    publishedAt: null,
    demo: true,
  }));
}
