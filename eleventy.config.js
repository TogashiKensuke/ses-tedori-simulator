import * as constants from './src/js/constants.js';
import * as inputs from './src/js/inputs.js';
import { formatYen, formatMan } from './src/js/format.js';

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy('src/css');
  eleventyConfig.addPassthroughCopy('src/img');
  eleventyConfig.addPassthroughCopy('src/js');

  // 料率・年齢・入力範囲などをテンプレートからも参照し、画面の文言と計算で値を二重管理しない
  eleventyConfig.addGlobalData('constants', constants);
  eleventyConfig.addGlobalData('inputs', inputs);

  eleventyConfig.addFilter('yen', formatYen);
  eleventyConfig.addFilter('man', formatMan);
  eleventyConfig.addFilter('step', inputs.stepOf);
  eleventyConfig.addFilter('ageRange', inputs.ageRangeText);
}

export const config = {
  dir: { input: 'src', output: '_site' },
};
