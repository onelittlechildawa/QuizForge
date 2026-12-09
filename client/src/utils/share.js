export function buildShareUrl(hashPath) {
  return `${window.location.origin}${window.location.pathname}#${hashPath}`;
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
}

export async function shareLink({ title, text, url, files = [] }) {
  if (navigator.share) {
    if (files.length && navigator.canShare?.({ files })) {
      await navigator.share({ title, text, url, files });
      return 'native-file';
    }
    await navigator.share({ title, text, url });
    return 'native';
  }
  await copyText(`${text ? `${text}\n` : ''}${url}`);
  return 'copied';
}

export function buildChannelCopy(payload) {
  const { kind, title, subtitle, typeCode, resultName, emoji, rarityText, url, compareUrl, tags = [] } = payload;
  const hashTags = [...new Set(['测趣工坊', 'QuizForge', '性格测试', 'MBTI', ...tags])]
    .slice(0, 5)
    .map((tag) => `#${String(tag).replace(/^#+/, '')}`)
    .join(' ');

  if (kind === 'result') {
    const headline = `我在《${title}》测出了 ${emoji || '✨'}「${resultName || typeCode}」（${typeCode}）`;
    const rarityLine = rarityText ? `，${rarityText}` : '';
    return {
      wechat: `${headline}${rarityLine}！\n${subtitle || ''}\n来测测你是什么型，还能和我比默契度 👉 ${compareUrl || url}`,
      xiaohongshu: [
        `${emoji || '✨'} 测完直接被看穿！我的《${title}》结果是「${resultName || typeCode}」(${typeCode})`,
        '',
        subtitle ? `💬 关键词解读：${subtitle}` : '',
        rarityText ? `📊 ${rarityText}` : '',
        '👇 扫码或点链接 1 分钟出结果，评论区来认领同型搭子～',
        `🔗 ${compareUrl || url}`,
        '',
        hashTags
      ].filter(Boolean).join('\n'),
      weibo: `${headline}${rarityLine}！来测测你是哪一型，顺便测测和我的默契度～ ${hashTags}`,
      qq: `【测趣工坊】${headline}${rarityLine}！\n点击链接测测你的结果 & 和我 PK 默契度：\n${compareUrl || url}`,
      x: `${headline}${rarityLine}! 测测你的类型 👇 ${hashTags}`,
      community: `刚在测趣工坊测了《${title}》，结果是 ${emoji || '✨'} ${resultName || typeCode}（${typeCode}）${rarityLine}。\n${subtitle || ''}\n链接放这了，欢迎同型打卡：${compareUrl || url}`,
      markdown: `> **${title}** — 我的结果是 **${emoji || '✨'} ${resultName || typeCode} (${typeCode})**\n>\n> ${subtitle || ''}\n>\n> [点击测测你的类型 & 默契度 PK](${compareUrl || url})`,
      embed: `<iframe src="${url}" width="100%" height="720" style="border:1px solid #dbe3ef;border-radius:14px;" loading="lazy" title="${title}"></iframe>`
    };
  }

  const quizHeadline = `发现一个超上头的 AI 趣味测评：《${title}》`;
  return {
    wechat: `${quizHeadline}\n${subtitle || '12 道情景题，生成你的专属 16 型人格画像！'}\n快点进来测测你是哪一型 👉 ${url}`,
    xiaohongshu: [
      `✨ 安利一个很好玩的测评：《${title}》`,
      '',
      subtitle ? `📝 ${subtitle}` : '📝 12 道趣味情景题，解锁四维雷达图 + 专属人格卡！',
      '👇 测完在评论区报出你的 4 字母代码找搭子！',
      `🔗 ${url}`,
      '',
      hashTags
    ].filter(Boolean).join('\n'),
    weibo: `${quizHeadline}，${subtitle || '12 道题解锁你的专属类型！'} ${hashTags}`,
    qq: `【测趣工坊】${quizHeadline}\n${subtitle || ''}\n戳这里一起测：${url}`,
    x: `${quizHeadline} ${hashTags}`,
    community: `推荐一份很有意思的测评《${title}》：${subtitle || '12 道题测出你的隐藏类型。'}\n传送门：${url}`,
    markdown: `> **${title}**\n>\n> ${subtitle || '来测趣工坊解锁你的专属类型报告'}\n>\n> [立即开始测评](${url})`,
    embed: `<iframe src="${url}" width="100%" height="720" style="border:1px solid #dbe3ef;border-radius:14px;" loading="lazy" title="${title}"></iframe>`
  };
}

export function buildExternalShareUrls(payload) {
  const copy = buildChannelCopy(payload);
  const targetUrl = payload.compareUrl || payload.url;
  const encodedUrl = encodeURIComponent(targetUrl);
  return {
    weibo: `https://service.weibo.com/share/share.php?url=${encodedUrl}&title=${encodeURIComponent(copy.weibo)}`,
    qzone: `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encodedUrl}&title=${encodeURIComponent(payload.title)}&summary=${encodeURIComponent(copy.qq)}&site=${encodeURIComponent('QuizForge 测趣工坊')}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(copy.x)}&url=${encodedUrl}`
  };
}
