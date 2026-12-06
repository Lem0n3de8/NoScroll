const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const contentScript = fs.readFileSync(
    path.join(__dirname, "..", "content", "content.js"),
    "utf8"
);
const scrollLockClass = "noscroll-home-feed-lock";
const pendingClass = "noscroll-home-feed-pending";
const hiddenClass = "hidden-by-extension";

function createClassList() {
    const classes = new Set();
    return {
        add(name) {
            classes.add(name);
        },
        contains(name) {
            return classes.has(name);
        },
        remove(name) {
            classes.delete(name);
        },
        toggle(name, force) {
            const shouldAdd = force === undefined ? !classes.has(name) : force;
            if (shouldAdd) classes.add(name);
            else classes.delete(name);
            return shouldAdd;
        }
    };
}

function createHarness(initialSettings = {}, readyState = "complete") {
    const listeners = {};
    const documentListeners = {};
    let mutationCallback;
    const posts = [createElement()];
    const body = {
        classList: createClassList(),
        style: {
            overflow: "",
            overflowPriority: "",
            setProperty(name, value, priority) {
                this[name] = value;
                this[`${name}Priority`] = priority;
            },
            removeProperty(name) {
                this[name] = "";
                this[`${name}Priority`] = "";
            }
        }
    };
    const location = { href: "https://www.instagram.com/", pathname: "/" };
    const settings = { ...initialSettings };
    let storageChangedListener;

    function createElement() {
        return { classList: createClassList() };
    }

    const documentElement = { classList: createClassList() };
    const document = {
        body,
        documentElement,
        readyState,
        addEventListener(event, callback) {
            documentListeners[event] = callback;
        },
        querySelector() {
            return null;
        },
        querySelectorAll(selector) {
            if (selector === "article") return posts;
            if (selector === "article.hidden-by-extension") {
                return posts.filter(post => post.classList.contains(hiddenClass));
            }
            return [];
        }
    };
    const browser = {
        storage: {
            local: {
                async get() {
                    return { ...settings };
                },
                onChanged: {
                    addListener(listener) {
                        storageChangedListener = listener;
                    }
                }
            }
        }
    };
    const window = {
        location,
        addEventListener(event, callback) {
            listeners[event] = callback;
        }
    };
    class TestMutationObserver {
        constructor(callback) {
            mutationCallback = callback;
        }

        observe() {}
    }

    const context = vm.createContext({
        browser,
        clearTimeout,
        console: { log() {}, warn() {} },
        document,
        location,
        MutationObserver: TestMutationObserver,
        setTimeout(callback) {
            callback();
            return 1;
        },
        window
    });
    vm.runInContext(contentScript, context);

    return {
        body,
        context,
        documentElement,
        location,
        posts,
        addPost() {
            const post = createElement();
            posts.push(post);
            return post;
        },
        fireDOMContentLoaded() {
            documentListeners.DOMContentLoaded();
        },
        setPath(pathname) {
            location.pathname = pathname;
            location.href = `https://www.instagram.com${pathname}`;
        },
        async initialize() {
            await vm.runInContext("applySettings()", context);
        },
        async changeSetting(name, value) {
            settings[name] = value;
            storageChangedListener({ [name]: { newValue: value } });
            await vm.runInContext("applySettings()", context);
        },
        navigateByMutation(pathname) {
            this.setPath(pathname);
            mutationCallback();
        },
        navigateByPopstate(pathname) {
            this.setPath(pathname);
            listeners.popstate();
        }
    };
}

test("homepage feed stays hidden until its saved setting is applied", async () => {
    const harness = createHarness({ homeFeed: true }, "loading");

    assert.equal(harness.documentElement.classList.contains(pendingClass), true);

    harness.fireDOMContentLoaded();
    await harness.initialize();

    assert.equal(harness.documentElement.classList.contains(pendingClass), false);
    assert.equal(harness.body.classList.contains(scrollLockClass), true);
    assert.equal(harness.posts[0].classList.contains(hiddenClass), true);
});

test("home page hides the feed and locks scrolling when enabled", async () => {
    const harness = createHarness({ homeFeed: true });

    await harness.initialize();

    assert.equal(harness.body.classList.contains(scrollLockClass), true);
    assert.equal(harness.posts[0].classList.contains(hiddenClass), true);
});

test("home page leaves the feed and scrolling enabled when the setting is off", async () => {
    const harness = createHarness({ homeFeed: false });

    await harness.initialize();

    assert.equal(harness.documentElement.classList.contains(pendingClass), false);
    assert.equal(harness.body.classList.contains(scrollLockClass), false);
    assert.equal(harness.posts[0].classList.contains(hiddenClass), false);
});

test("home to own profile restores scrolling without revealing retained home posts", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();

    harness.navigateByMutation("/darshanhalesh/");

    assert.equal(harness.body.classList.contains(scrollLockClass), false);
    await harness.initialize();
    assert.equal(harness.posts[0].classList.contains(hiddenClass), true);

    const profilePost = harness.addPost();
    await harness.initialize();
    assert.equal(profilePost.classList.contains(hiddenClass), false);
});

test("home to another user's profile restores scrolling", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();

    harness.navigateByMutation("/instagram/");

    assert.equal(harness.body.classList.contains(scrollLockClass), false);
});

test("profile posts, saved posts, and tagged posts remain scrollable", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();
    harness.navigateByMutation("/darshanhalesh/");

    for (const route of ["/p/ABC123/", "/darshanhalesh/saved/", "/darshanhalesh/tagged/"]) {
        harness.navigateByMutation(route);
        assert.equal(harness.body.classList.contains(scrollLockClass), false, route);
    }
});

test("returning from profile to home locks scrolling again", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();
    harness.navigateByMutation("/darshanhalesh/");

    harness.navigateByMutation("/");

    assert.equal(harness.body.classList.contains(scrollLockClass), true);
    await harness.initialize();
    assert.equal(harness.posts[0].classList.contains(hiddenClass), true);
});

test("browser back and forward update the lock from the current route", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();

    harness.navigateByPopstate("/darshanhalesh/");
    assert.equal(harness.body.classList.contains(scrollLockClass), false);

    harness.navigateByPopstate("/");
    assert.equal(harness.body.classList.contains(scrollLockClass), true);
});

test("repeated navigation does not leave a stale scroll lock", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();

    for (let i = 0; i < 3; i++) {
        harness.navigateByMutation("/instagram/");
        assert.equal(harness.body.classList.contains(scrollLockClass), false);
        harness.navigateByMutation("/");
        assert.equal(harness.body.classList.contains(scrollLockClass), true);
    }
});

test("setting changes dynamically enable and disable the home lock", async () => {
    const harness = createHarness({ homeFeed: false });
    await harness.initialize();

    harness.navigateByMutation("/darshanhalesh/");
    await harness.changeSetting("homeFeed", true);
    assert.equal(harness.body.classList.contains(scrollLockClass), false);

    harness.navigateByMutation("/");
    assert.equal(harness.body.classList.contains(scrollLockClass), true);

    await harness.changeSetting("homeFeed", false);
    assert.equal(harness.body.classList.contains(scrollLockClass), false);
});

test("disabling the setting off-home preserves retained posts until returning home", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();
    const homePost = harness.posts[0];

    harness.navigateByMutation("/darshanhalesh/");
    await harness.initialize();
    await harness.changeSetting("homeFeed", false);

    assert.equal(harness.body.classList.contains(scrollLockClass), false);
    assert.equal(homePost.classList.contains(hiddenClass), true);

    harness.navigateByMutation("/");
    await harness.initialize();

    assert.equal(harness.body.classList.contains(scrollLockClass), false);
    assert.equal(homePost.classList.contains(hiddenClass), false);
});

test("messages and discussions routes are unaffected", async () => {
    const harness = createHarness({ homeFeed: true });
    await harness.initialize();

    for (const route of ["/direct/inbox/", "/direct/t/123456/"]) {
        harness.navigateByMutation(route);
        assert.equal(harness.body.classList.contains(scrollLockClass), false, route);
    }
});

test("native inline modal scroll locking is preserved after navigation", async () => {
    const harness = createHarness({ homeFeed: true });
    harness.body.style.setProperty("overflow", "hidden", "important");
    await harness.initialize();

    harness.navigateByMutation("/darshanhalesh/");

    assert.equal(harness.body.classList.contains(scrollLockClass), false);
    assert.equal(harness.body.style.overflow, "hidden");
    assert.equal(harness.body.style.overflowPriority, "important");
});
