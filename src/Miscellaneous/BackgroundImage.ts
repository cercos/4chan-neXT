import BoardConfig from "../General/BoardConfig";
import Settings from "../General/Settings";
import { Conf, d } from "../globals/globals";
import Main from "../main/Main";
import $ from "../platform/$";
import { chooseBackgroundImage, cssURL, parseBackgroundImageURLs } from "./BackgroundImageLogic";

const BackgroundImage = {
  el: null as HTMLElement | null,
  url: null as string | null,

  init() {
    if (!Conf['Background Image']) { return; }
    Main.ready(() => {
      BackgroundImage.update();
      BoardConfig.ready(BackgroundImage.update);
    });
  },

  urls() {
    return parseBackgroundImageURLs(Settings.styleConf('backgroundImageURLs'));
  },

  update() {
    const url = Conf['Background Image'] ? chooseBackgroundImage(BackgroundImage.urls(), BackgroundImage.url) : undefined;
    if (!url) {
      if (BackgroundImage.el) { $.rm(BackgroundImage.el); }
      BackgroundImage.el = null;
      BackgroundImage.url = null;
      return;
    }
    if (!BackgroundImage.el) {
      BackgroundImage.el = $.el('div', { id: 'backgroundimage' }) as HTMLElement;
      $.add(d.body, BackgroundImage.el);
    }
    if (url !== BackgroundImage.url) {
      BackgroundImage.el.style.backgroundImage = cssURL(url);
      BackgroundImage.url = url;
    }
  },
};
export default BackgroundImage;
