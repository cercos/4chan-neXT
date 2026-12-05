import Callbacks from "../classes/Callbacks";
import type Post from "../classes/Post";
import { g, Conf, doc } from "../globals/globals";
import $ from "../platform/$";
import { dict } from "../platform/helpers";
import QuoteInline from "./QuoteInline";
import QuotePreview from "./QuotePreview";
import QuoteYou from "./QuoteYou";

var QuoteBacklink = {
  // Backlinks appending need to work for:
  //  - previous, same, and following posts.
  //  - existing and yet-to-exist posts.
  //  - newly fetched posts.
  //  - in copies.
  // XXX what about order for fetched posts?
  //
  // First callback creates backlinks and add them to relevant containers.
  // Second callback adds relevant containers into posts.
  // This is is so that fetched posts can get their backlinks,
  // and that as much backlinks are appended in the background as possible.
  containers: dict(),
  bottomBacklinks: null as any, // loose: late-assigned singleton prop
  init() {
    if ((g.VIEW !== 'index' && g.VIEW !== 'thread') || !Conf['Quote Backlinks']) { return; }

    // Add a class to differentiate when backlinks are at
    // the top (default) or bottom of a post
    if (this.bottomBacklinks = Conf['Bottom Backlinks']) {
      $.addClass(doc, 'bottom-backlinks');
    }

    Callbacks.Post.push({
      name: 'Quote Backlinking Part 1',
      cb:   this.firstNode
    });
    return Callbacks.Post.push({
      name: 'Quote Backlinking Part 2',
      cb:   this.secondNode
    });
  },
  firstNode(this: Post) {
    if (this.isClone || !this.quotes.length || this.isRebuilt) { return; }
    const markYours = Conf['Mark Quotes of You'] && QuoteYou.isYou(this);
    const a = $.el('a', {
      href: g.SITE!.Build.postURL(this.board.ID, this.thread.ID, this.ID),
      className: this.isHidden ? 'filtered backlink' : 'backlink',
      textContent: Conf['backlink'].replace(/%(?:id|%)/g, (x: string) => {
        const map = {'%id': this.ID, '%%': '%'};
        return map[x as keyof typeof map];
      })
    }
    );
    if (markYours) { $.add(a, QuoteYou.mark.cloneNode(true)); }
    for (var quote of this.quotes) {
      var post;
      var containers = [QuoteBacklink.getContainer(quote)];
      if ((post = g.posts!.get(quote)) && (post.nodes as any).backlinkContainer) {
        // Don't add OP clones when OP Backlinks is disabled,
        // as the clones won't have the backlink containers.
        for (var clone of post.clones) {
          containers.push((clone.nodes as any).backlinkContainer);
        }
      }
      for (var container of containers) {
        var link = a.cloneNode(true) as HTMLAnchorElement;
        var nodes = container.firstChild ? [$.tn(' '), link] : [link];
        if (Conf['Quote Previewing']) {
          $.on(link, 'mouseover', QuotePreview.mouseover);
        }
        if (Conf['Quote Inlining']) {
          $.on(link, 'click', QuoteInline.toggle);
          if (Conf['Quote Hash Navigation']) {
            var hash = QuoteInline.qiQuote(link, $.hasClass(link, 'filtered'));
            nodes.push(hash);
          }
        }
        $.add(container, nodes);
      }
      if (post) { QuoteBacklink.markHot(post, containers[0]); }
    }
  },
  markHot(post: Post, container: HTMLElement) {
    if (!Conf['Mark Hot Posts'] || $.hasClass(post.nodes.root, 'hot-post')) { return; }
    if (container.getElementsByClassName('backlink').length < +Conf['Hot Post Threshold']) { return; }
    $.addClass(post.nodes.root, 'hot-post');
    for (const clone of post.clones) { $.addClass(clone.nodes.root, 'hot-post'); }
  },
  secondNode(this: Post) {
    if (this.isClone && (this.origin.isReply || Conf['OP Backlinks'])) {
      (this.nodes as any).backlinkContainer = $('.container', this.nodes.post);
      return;
    }
    // Don't backlink the OP.
    if (!this.isReply && !Conf['OP Backlinks']) { return; }
    const container = QuoteBacklink.getContainer(this.fullID);
    (this.nodes as any).backlinkContainer = container;
    QuoteBacklink.markHot(this, container);
    if (QuoteBacklink.bottomBacklinks) {
      return $.add(this.nodes.post, container);
    } else {
      return $.add(this.nodes.info, container);
    }
  },
  getContainer(id: string) {
    return this.containers[id] ||
      (this.containers[id] = $.el('span', {className: 'container'}));
  }
};
export default QuoteBacklink;
