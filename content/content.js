// Target properties
const CONFIG = {
    instagramUrl: "https://www.instagram.com/",
    selectors:{
        homePageStories: '[data-pagelet="story_tray"]',
        reelsTab: 'a[href="/reels/"]',
        exploreTab: 'a[href="/explore/"]',
        loadingState: '[data-visualcompletion="loading-state"]',
        comments: '[aria-label="Comment"]',
        button: '[role="button"]',
        likeSvg: '[aria-label="Like"]',
        unLikeSvg: '[aria-label="Unlike"]',
        likeCount: '[role="button"]',
        commentLike: '[height="12]"'
    }
}

const HOME_PAGE_SCROLL_LOCK_CLASS = "noscroll-home-feed-lock";
const HOME_FEED_PENDING_CLASS = "noscroll-home-feed-pending";
let homeFeedEnabled = false;
let initialSettingsLoad = true;
let lastPathname = location.pathname;

if (lastPathname === "/" && document.documentElement) {
    document.documentElement.classList.add(HOME_FEED_PENDING_CLASS);
}

function setHomeFeedScrollLock(shouldLock) {
    if (document.body.classList.contains(HOME_PAGE_SCROLL_LOCK_CLASS) !== shouldLock) {
        document.body.classList.toggle(HOME_PAGE_SCROLL_LOCK_CLASS, shouldLock);
    }
}

// Settings 
function setStoriesHidden(hidden) {
    const stories = document.querySelector(CONFIG.selectors.homePageStories);
    if (!stories) return;
    stories.classList.toggle("hidden-by-extension", hidden);
}

function hideHomeFeed(hidden){
    homeFeedEnabled = hidden;
    const isHomePage = location.pathname === "/";
    const shouldHideFeed = hidden && isHomePage;

    if (isHomePage) {
        const posts = document.querySelectorAll("article");
        const loadingWheel = document.querySelector(CONFIG.selectors.loadingState);

        for (const post of posts){
            post.classList.toggle("hidden-by-extension", hidden);
        }
        // Remove the loading wheel
        if (loadingWheel) loadingWheel.classList.toggle("hidden-by-extension", hidden);
    }

    setHomeFeedScrollLock(shouldHideFeed);
}

function updateHomeFeedScrollLock() {
    const currentPathname = location.pathname;
    const shouldLockScroll = homeFeedEnabled && currentPathname === "/";
    const routeChanged = currentPathname !== lastPathname;
    lastPathname = currentPathname;

    if (routeChanged && shouldLockScroll) {
        hideHomeFeed(true);
        return;
    }

    setHomeFeedScrollLock(shouldLockScroll);
}

function setGrayScale(enabled){
    // img -> profile pictures, image posts 
    const imgs = document.querySelectorAll("img");
    for (const img of imgs){
        img.classList.toggle("apply-grayscale", enabled);
    }
    // video -> video posts
    const videos = document.querySelectorAll("video");
    for (const video of videos){
        video.classList.toggle("apply-grayscale", enabled);
    }
    // button -> image post page button
    const buttons = document.querySelectorAll("button");
    for (const button of buttons){
        button.classList.toggle("apply-grayscale", enabled);
    }
    // svg -> repost blue icon
    const svgs = document.querySelectorAll("svg");
    for (const svg of svgs){
        svg.classList.toggle("apply-grayscale", enabled);
    }
    // a -> hashtags
    const as = document.querySelectorAll("a");
    for (const a of as){
        a.classList.toggle("apply-grayscale", enabled);
    }
    // canvas -> story rainbow/green circle
    const canvases = document.querySelectorAll("canvas");
    for (const canvas of canvases){
        canvas.classList.toggle("apply-grayscale", enabled);
    }
}

function setVoidMode(enabled){
    const html = document.documentElement;
    if (html) html.classList.toggle("hidden-by-extension", enabled);
}

function hideCommentButtons(enabled){
    const comments = document.querySelectorAll(CONFIG.selectors.comments);

    for (const comment of comments){
        // Comment SVG span
        const span = comment.closest('span');

        // Comment count span
        const nextSpan = span?.nextElementSibling?.matches('span')
            ? span.nextElementSibling
            : null;

        span?.classList.toggle("hidden-by-extension", enabled);
        nextSpan?.classList.toggle("hidden-by-extension", enabled);
    }
}

function hideCommentSection(enabled){
    if (!location.pathname.startsWith("/p/")) return;

    const ULs = document.querySelectorAll("ul");

    for (const ul of ULs){
        if (
            ul?.classList.contains("_a9z6") ||
            ul?.classList.contains("_a9z9") ||
            ul?.classList.contains("_a9za")
        ) {
            ul.classList.toggle("hidden-by-extension", enabled);
        }
    }
    const h2 = [...document.querySelectorAll("h2")]
    .find(el => el.textContent.trim() === "No comments yet.");
    const span = [...document.querySelectorAll("span")]
    .find(el => el.textContent.trim() === "Start the conversation.")
    h2?.classList.toggle("hidden-by-extension", enabled);
    span?.classList.toggle("hidden-by-extension", enabled)

}

function muteAudio(enabled){
    console.warn("FUNCTION MUTEAUDIO IS CALLED", enabled);
    if (enabled){
        console.log("MUTED AUDIO IS ENABLED");
        const videos = document.querySelectorAll("video");

        for (const video of videos){
            console.log(video);
            video.muted = true;
            video.volume = 0;
        };
    }
}

function hideLikes(enabled){
    const hearts = document.querySelectorAll(
        `${CONFIG.selectors.likeSvg}, ${CONFIG.selectors.unLikeSvg}`
    );

    for (const svg of hearts){
        // Ignore the "like comment" hearts (posts/reels hearts are 24px)
        if (Number(svg.getAttribute("height")) < 24) continue;
        const likeButton = svg.closest("span")?.parentElement?.closest("span");
        const likeCount = likeButton?.nextElementSibling;

        likeButton?.classList.toggle("hidden-by-extension", enabled);

        // When a post has no visible like count, the next sibling is the 
        // comment button instead, so only hide it if it's the count
        if (likeCount?.matches(CONFIG.selectors.likeCount)){
            likeCount.classList.toggle("hidden-by-extension", enabled);
        }
    }
}

// Reels
function setReelsTabHidden(){
    const reelsTab = document.querySelector(CONFIG.selectors.reelsTab);
    if (!reelsTab) return;

    reelsTab.classList.add("hidden-by-extension");
}

function blockReelsPage() {
    if (window.location.href.includes('instagram.com/reels')){
        window.location.href = CONFIG.instagramUrl;
    }
}


function updateExplorePage(){
    console.log("ExplorePAGE:");
    if (!(location.pathname === "/explore/")){
        console.log("YOU ARE NOT ON EXPLORE PAGE");
        
        try{
            const loadingWheel = document.querySelector(CONFIG.selectors.loadingState);
            if (loadingWheel) loadingWheel.classList.remove("hidden-by-extension");
        }
        catch{
            return
        }
    }
    else{
        console.log("YOU ARE ON EXPLORE PAGE");
        const anchors = document.querySelectorAll("a");
        const loadingWheel = document.querySelector(CONFIG.selectors.loadingState);

        for (const anchor of anchors){
            if (anchor.href.includes("/p/")){
                anchor.classList.add("hidden-by-extension");
            } 
        }

        if (loadingWheel) loadingWheel.classList.add("hidden-by-extension");
    }
}



async function applySettings() {
    try {
        const settings = await browser.storage.local.get();

        // Home page settings
        if (window.location.pathname === "/") {
            setStoriesHidden(settings.homeStories ?? false);
        }
        hideHomeFeed(settings.homeFeed ?? false);

        // User settings
        setVoidMode(settings.voidMode ?? false);
        setReelsTabHidden(settings.sideReels ?? false);
        setGrayScale(settings.grayScale ?? false);
        hideCommentButtons(settings.hideComments ?? false);
        hideCommentSection(settings.hideComments ?? false);
        muteAudio(settings.muteAudio ?? false);
        hideLikes(settings.hideLikes ?? false);

        // Auto enabled settings
        updateExplorePage();
        blockReelsPage();
    } finally {
        if (initialSettingsLoad) {
            document.documentElement.classList.remove(HOME_FEED_PENDING_CLASS);
            initialSettingsLoad = false;
        }
    }
}

let applyTimeout;

const observer = new MutationObserver(() => {
    updateHomeFeedScrollLock();
    clearTimeout(applyTimeout);

    applyTimeout = setTimeout(() => {
        applySettings();
    }, 100);
});

let contentInitialized = false;

function initializeContentScript() {
    if (contentInitialized) return;
    contentInitialized = true;

    browser.storage.local.onChanged.addListener((changes) => {
        // When user settings change, rerun
        console.log("Detected changes", changes);
        applySettings();
    });

    window.addEventListener("popstate", updateHomeFeedScrollLock);

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    applySettings();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeContentScript, { once: true });
} else {
    initializeContentScript();
}
