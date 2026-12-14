export interface AboutConfig {
  page: { title: string; subtitle: string };
  name: string;
  displayName: string;
  title: string;
  description: string[];
  avatar: string;
  githubAvatar: string;
  githubUsername: string;
  githubRepo: string;
  links: { href: string; ariaLabel: string; title: string; icon: string }[];
  techStack: { name: string; icon: string; color: string }[];
}

const aboutConfig: AboutConfig = {
  'page': {
    'title': 'About Me',
    'subtitle': '一个热爱生活与技术的普通人！'
  },
  'name': 'KoBariDev',
  'displayName': 'Xiaozhang',
  'title': '全栈开发者 & 开源爱好者',
  'description': [
    '👋 你好！我是 KoBariDev，一名热爱技术的全栈开发者。',
    '💻 专注于前端开发和用户体验设计，喜欢探索新技术，享受用代码解决问题的过程。',
    '🌱 坚信开源精神，积极参与开源项目，相信技术可以让世界变得更美好。'
  ],
  'avatar': '/profile.png',
  'githubAvatar': 'https://github.com/kobaridev.png',
  'githubUsername': 'kobaridev',
  'githubRepo': 'RyuChan',
  'links': [
    {
      'href': 'https://github.com/kobaridev',
      'ariaLabel': 'Github',
      'title': 'Github',
      'icon': 'lucide:github'
    },
    {
      'href': 'https://twitter.com/xzz_ya',
      'ariaLabel': 'Twitter',
      'title': 'Twitter',
      'icon': 'lucide:twitter'
    },
    {
      'href': 'mailto:xzzya03@outlook.com',
      'ariaLabel': 'Email',
      'title': 'Email',
      'icon': 'lucide:mail'
    }
  ],
  'techStack': [
    {
      'name': 'Astro',
      'icon': 'simple-icons:astro',
      'color': 'oklch(0.5 0.2 300)'
    },
    {
      'name': 'JavaScript',
      'icon': 'simple-icons:javascript',
      'color': 'oklch(0.8 0.2 80)'
    },
    {
      'name': 'TypeScript',
      'icon': 'simple-icons:typescript',
      'color': 'oklch(0.6 0.2 250)'
    },
    {
      'name': 'React',
      'icon': 'simple-icons:react',
      'color': 'oklch(0.7 0.2 200)'
    },
    {
      'name': 'Node.js',
      'icon': 'simple-icons:nodedotjs',
      'color': 'oklch(0.7 0.2 140)'
    },
    {
      'name': 'TailwindCSS',
      'icon': 'simple-icons:tailwindcss',
      'color': 'oklch(0.6 0.2 220)'
    },
    {
      'name': 'HTML5',
      'icon': 'simple-icons:html5',
      'color': 'oklch(0.7 0.2 30)'
    },
    {
      'name': 'CSS3',
      'icon': 'simple-icons:css3',
      'color': 'oklch(0.7 0.2 220)'
    },
    {
      'name': 'Git',
      'icon': 'simple-icons:git',
      'color': 'oklch(0.7 0.2 30)'
    },
    {
      'name': 'Python',
      'icon': 'simple-icons:python',
      'color': 'oklch(0.7 0.2 250)'
    },
    {
      'name': 'Docker',
      'icon': 'simple-icons:docker',
      'color': 'oklch(0.6 0.2 200)'
    },
    {
      'name': 'Vue.js',
      'icon': 'simple-icons:vuedotjs',
      'color': 'oklch(0.6 0.2 120)'
    }
  ]
}

export default aboutConfig;
