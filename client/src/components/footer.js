export function renderFooter() {
  return `
    <footer class="site-footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <div class="footer-brand-row">
            <span class="brand-mark brand-mark-sm"><i data-lucide="sparkles"></i></span>
            <strong>QuizForge 测趣工坊</strong>
          </div>
          <p>AI 驱动的开放式趣味人格测评社区。把任何灵感变成 12 道情景题、四维画像与可多渠道分享的专属人格报告。</p>
        </div>

        <div class="footer-links">
          <div>
            <h4>探索社区</h4>
            <a href="#/">精选首页</a>
            <a href="#/discover">发现广场与榜单</a>
            <a href="#/create">AI 创建测评</a>
            <a href="#/me">我的测评档案</a>
          </div>
          <div>
            <h4>平台特性</h4>
            <span>四维 16 型评分引擎</span>
            <span>好友默契度双人 PK</span>
            <span>一键多渠道海报分发</span>
            <span>Cloudflare D1 实时持久化</span>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${new Date().getFullYear()} QuizForge 测趣工坊 · 所有测评均为娱乐与自我表达参考</span>
        <span>由 DeepSeek + Cloudflare Edge 强力驱动</span>
      </div>
    </footer>
  `;
}
