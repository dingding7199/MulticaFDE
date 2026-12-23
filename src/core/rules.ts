export type Classification = {
  category: string;
  advice: string;
};

export type Classifier = (text: string) => Classification;

type Rule = {
  category: string;
  advice: string;
  pattern: RegExp;
};

const RULES: readonly Rule[] = [
  {
    category: '性能',
    advice: '检查导出耗时并定位瓶颈',
    pattern: /慢|耗时|卡顿|性能|超时/,
  },
  {
    category: '稳定性',
    advice: '收集复现步骤与设备信息，转交技术排查',
    pattern: /崩溃|闪退|报错|无法登录|打不开/,
  },
];

export const OTHER_CLASSIFICATION: Classification = {
  category: '其他',
  advice: '已记录反馈，建议转交对应团队人工跟进',
};

export const classifyFeedback: Classifier = (text) => {
  const normalized = text.trim();
  for (const rule of RULES) {
    if (rule.pattern.test(normalized)) {
      return { category: rule.category, advice: rule.advice };
    }
  }
  return { ...OTHER_CLASSIFICATION };
};
