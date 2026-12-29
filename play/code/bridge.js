// The editor talks to the game through the page around it, as it does through WebKit on a Mac.
self.tapeoutPost = m => parent.postMessage(m, location.origin);
