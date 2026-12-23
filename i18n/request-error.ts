import en from '../messages/en.json';
import hi from '../messages/hi.json';

export function requestError() {
  return typeof document !== 'undefined' && document.documentElement.lang === 'hi' ? hi.App.requestFailed : en.App.requestFailed;
}
