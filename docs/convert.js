import { convertLinks } from './links.mjs';

const source = document.getElementById('source');
const output = document.getElementById('output');
const countLabel = document.getElementById('count');
const copy = document.getElementById('copy');
const feedback = document.getElementById('feedback');

function update() {
  const {output: result, count, skipped} = convertLinks(source.value);
  output.value = result;
  countLabel.textContent = count + '件を変換' + (skipped ? '・' + skipped + '件を保留' : '');
  feedback.textContent = skipped ? '追加のパラメーターや特殊な形式のリンクは変更していません。'
    : source.value && !count ? '変換が必要な記事リンクはありません。' : '';
  copy.disabled = count === 0;
}
source.addEventListener('input', update);
document.getElementById('clear').addEventListener('click', () => {
  source.value = '';
  update();
  source.focus();
});
copy.addEventListener('click', async () => {
  const value = output.value;
  try {
    await navigator.clipboard.writeText(value);
    if (value === output.value) feedback.textContent = 'コピーしました。掲載先の編集画面で貼り替えてください。';
  } catch {
    output.focus();
    output.select();
    feedback.textContent = '選択した変換結果を手動でコピーしてください。';
  }
});
update();
