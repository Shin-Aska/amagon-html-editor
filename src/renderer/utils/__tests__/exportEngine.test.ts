import {describe, expect, it} from 'vitest'
import {parse} from 'parse5'
import {exportProject} from '../exportEngine'
import type {ProjectData} from '../../store/types'
import {createBlock, createDefaultTheme} from '../../store/types'

const RAW_HTML_BG_URL = 'app-media://project/bg.png';
const RAW_HTML_INNER_URL = 'app-media://project/inner.png';

describe('exportEngine', () => {
    it('exports typed project widget fields from the snapshot, including local links and arbitrary image field names', async () => {
        const type = 'custom-feature';
        const image = 'app-media://project-asset/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/assets/cover%20image.png';
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Feature cards', framework: 'vanilla', theme: createDefaultTheme(), globalStyles: {},
                widgetTypes: [{
                    type, label: 'Feature',
                    props: {
                        picture: {type: 'image', label: 'Picture', default: ''},
                        destination: {type: 'url', label: 'Link', default: 'program#times'},
                        title: {type: 'text', label: 'Name', default: 'Details'},
                    },
                    parts: [
                        {tag: 'img', srcProp: 'picture', altProp: 'title'},
                        {tag: 'a', hrefProp: 'destination', textProp: 'title'},
                    ],
                }],
            },
            pages: [
                {id: 'home', title: 'Home', slug: 'index', meta: {}, blocks: [
                    createBlock('container', {children: [
                        createBlock(type, {props: {picture: image, title: 'What & when'}}),
                        createBlock(type, {props: {destination: './program.html#tickets'}}),
                    ]}),
                ]},
                {id: 'times', title: 'Program', slug: 'program', meta: {}, blocks: []},
            ],
            userBlocks: [],
        };
        const files = await exportProject(project, {
            resolveAsset: async url => url === image ? {bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png'} : null,
        });
        const html = String(files.find(file => file.path === 'index.html')?.content);
        expect(html).toContain('<img src="./assets/cover_image.png" alt="What &amp; when">');
        expect(html).toContain('<a href="./program.html#times">What &amp; when</a>');
        expect(html).toContain('<a href="./program.html#tickets">Details</a>');
        expect(html).not.toMatch(/app-media:|custom-feature|data-widget-/);
        expect(files.find(file => file.path === 'assets/cover_image.png')?.content).toEqual(new Uint8Array([1, 2, 3]));
    });

    it('exports encoded filename variants with matching portable HTML references and bytes', async () => {
        const cases = [
            ['with%20space.png', 'with_space.png'],
            ['100%25.png', '100_.png'],
            ['literal%2520name.png', 'literal_20name.png'],
            ['literal%252Fname.png', 'literal_2Fname.png'],
            ['caf%C3%A9.png', 'caf_.png'],
            ['hash%23name.png', 'hash_name.png'],
        ] as const;
        const urls = cases.map(([encoded]) => `app-media://project-asset/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/assets/${encoded}`);
        const payloads = new Map(urls.map((url, index) => [url, new Uint8Array([index + 1, 20, 30])]));
        const resolved: string[] = [];
        const project: ProjectData = {
            customCss: '',
            projectSettings: {name: 'Filename export', framework: 'vanilla', theme: createDefaultTheme(), globalStyles: {}},
            pages: [{id: 'home', title: 'Home', slug: 'index', meta: {}, blocks: urls.map((src) => createBlock('image', {props: {src}}))}],
            userBlocks: [],
        };
        const files = await exportProject(project, {
            resolveAsset: async (url) => {
                resolved.push(url);
                const bytes = payloads.get(url);
                return bytes === undefined ? null : {bytes, mimeType: 'image/png'};
            },
        });
        const html = files.find(file => file.path === 'index.html')?.content;
        expect(typeof html).toBe('string');
        expect(html).not.toContain('app-media://');
        for (const [index, [, filename]] of cases.entries()) {
            expect(html).toContain(`src="./assets/${filename}"`);
            expect(files.find(file => file.path === `assets/${filename}`)?.content).toEqual(payloads.get(urls[index]));
        }
        expect(resolved.sort()).toEqual([...urls].sort());
    });

    it.each(["assets/fonts/My Font%20.ttf", "app-media://project-asset/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/assets/fonts/My%20Font%2520.ttf"])(
        'exports imported and reopened fonts through the current session: %s', async (relativePath) => {
            const project: ProjectData = {
                customCss: '', userBlocks: [], pages: [{id: 'home', title: 'Home', slug: 'index', meta: {}, blocks: []}],
                projectSettings: {name: 'Fonts', framework: 'vanilla', theme: createDefaultTheme(), globalStyles: {}, fonts: [
                    {id: 'font', name: 'My Font', fileName: 'My Font%20.ttf', relativePath, format: 'ttf', source: 'imported'},
                ]},
            };
            const requested: string[] = [];
            const files = await exportProject(project, {
                projectSessionId: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
                resolveAsset: async url => {
                    requested.push(url);
                    return url === 'app-media://project-asset/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/assets/fonts/My%20Font%2520.ttf'
                        ? {bytes: new Uint8Array([1, 2, 3])} : null;
                },
            });
            expect(requested).toEqual(['app-media://project-asset/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/assets/fonts/My%20Font%2520.ttf']);
            expect(files.find(file => file.path === 'assets/fonts/My_Font_20.ttf')?.content).toEqual(new Uint8Array([1, 2, 3]));
            expect(files.find(file => file.path === 'styles.css')?.content).toContain('./assets/fonts/My_Font_20.ttf');
            expect(files.find(file => file.path === 'styles.css')?.content).not.toContain('app-media://');
        },
    );

    it('keeps distinct font files when safe export filenames collide', async () => {
        const project: ProjectData = {
            customCss: '', userBlocks: [], pages: [],
            projectSettings: {name: 'Fonts', framework: 'vanilla', theme: createDefaultTheme(), globalStyles: {}, fonts: ['a b.ttf', 'a#b.ttf'].map((fileName, index) => ({
                id: String(index), name: String(index), fileName, relativePath: `assets/fonts/${fileName}`, format: 'ttf', source: 'imported',
            }))},
        };
        const files = await exportProject(project, {projectSessionId: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', resolveAsset: async url => ({bytes: new Uint8Array([url.includes('%23') ? 2 : 1])})});
        expect(files.find(file => file.path === 'assets/fonts/a_b.ttf')?.content).toEqual(new Uint8Array([1]));
        expect(files.find(file => file.path === 'assets/fonts/a_b_1.ttf')?.content).toEqual(new Uint8Array([2]));
        const css = files.find(file => file.path === 'styles.css')?.content;
        expect(css).toContain('./assets/fonts/a_b.ttf');
        expect(css).toContain('./assets/fonts/a_b_1.ttf');
    });

    it('consolidates app-media assets into assets/ and rewrites HTML refs to ./assets/...', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('image', {
                            props: {src: 'app-media://project/photos/my-photo.png', alt: 'A'}
                        }),
                        createBlock('image', {
                            props: {src: 'app-media://project/other/my-photo.png', alt: 'B'}
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async (url) => {
                if (url.includes('photos/')) {
                    return {bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png'}
                }
                return {bytes: new Uint8Array([4, 5, 6]), mimeType: 'image/png'}
            }
        });

        const html = files.find((f) => f.path === 'index.html');
        expect(html && typeof html.content === 'string' ? html.content : '').toContain(
            'src="./assets/my-photo.png"'
        );
        expect(html && typeof html.content === 'string' ? html.content : '').toContain(
            'src="./assets/my-photo-1.png"'
        );
        expect(html && typeof html.content === 'string' ? html.content : '').not.toContain('app-media://');

        expect(files.some((f) => f.path === 'assets/my-photo.png')).toBe(true);
        expect(files.some((f) => f.path === 'assets/my-photo-1.png')).toBe(true)
    });

    it('rewrites asset references inside raw-html block content', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('raw-html', {
                            content:
                                `<div style="background-image: url(${RAW_HTML_BG_URL})">` +
                                `<img src="${RAW_HTML_INNER_URL}" alt="Imported asset" />` +
                                '</div>'
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => ({bytes: new Uint8Array([1]), mimeType: 'image/png'})
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';

        expect(htmlText).toContain('./assets/bg.png');
        expect(htmlText).toContain('./assets/inner.png');
        expect(htmlText).not.toContain('app-media://')
    });

    it('strips editor-only classes from exported HTML', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('container', {
                            classes: ['html-editor-selected', 'canvas-outline', 'editor-hover', 'container']
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';

        expect(htmlText).toContain('class="container"');
        expect(htmlText).not.toContain('html-editor-');
        expect(htmlText).not.toContain('canvas-');
        expect(htmlText).not.toContain('editor-')
    });

    it('rewrites internal multi-page links to correct .html files', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'home',
                    title: 'Home',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('link', {
                            props: {text: 'About', href: 'about#team'}
                        }),
                        createBlock('link', {
                            props: {text: 'Contact', href: 'page:contact?x=1'}
                        })
                    ]
                },
                {
                    id: 'about',
                    title: 'About',
                    slug: 'about',
                    meta: {},
                    blocks: []
                },
                {
                    id: 'contact',
                    title: 'Contact',
                    slug: 'contact',
                    meta: {},
                    blocks: []
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('href="./about.html#team"');
        expect(htmlText).toContain('href="./contact.html?x=1"')
    });

    it('supports includeJs=false (omits framework scripts but keeps CSS)', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'bootstrap-5',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: []
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            includeJs: false,
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('bootstrap.min.css');
        expect(htmlText).not.toContain('bootstrap.bundle.min.js')
    });

    it('exports project fonts into assets/fonts and emits @font-face with relative src URLs', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {},
                fonts: [
                    {
                        id: 'font_1',
                        name: 'My Font',
                        fileName: 'MyFont-Regular.woff2',
                        relativePath: 'assets/fonts/MyFont-Regular.woff2',
                        format: 'woff2',
                        weight: '400',
                        style: 'normal',
                        source: 'imported'
                    }
                ]
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: []
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async (url) => {
                if (url === 'app-media://project-asset/assets/fonts/MyFont-Regular.woff2') {
                    return {bytes: new Uint8Array([9, 8, 7]), mimeType: 'font/woff2'}
                }
                return null
            }
        });

        const fontFile = files.find((f) => f.path === 'assets/fonts/MyFont-Regular.woff2');
        expect(fontFile && fontFile.content instanceof Uint8Array ? Array.from(fontFile.content) : []).toEqual([
            9, 8, 7
        ]);

        const cssFile = files.find((f) => f.path === 'styles.css');
        const cssText = cssFile && typeof cssFile.content === 'string' ? cssFile.content : '';
        expect(cssText).toContain('@font-face {');
        expect(cssText).toContain('font-family: "My Font";');
        expect(cssText).toContain('src: url("./assets/fonts/MyFont-Regular.woff2");');

        const inline = await exportProject(project, {
            inlineAssets: true, inlineCss: true,
            resolveAsset: async () => ({bytes: new Uint8Array([9, 8, 7]), mimeType: 'font/woff2'})
        });
        expect(inline).toHaveLength(1);
        expect(inline[0].content).toContain('src: url("data:font/woff2;base64,CQgH");');
        expect(inline[0].content).not.toContain('./assets/fonts/');
        expect(project.projectSettings.fonts?.[0].relativePath).toBe('assets/fonts/MyFont-Regular.woff2')
    });

    it('skips Google Fonts CDN links for self-hosted font families but keeps missing families', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: {
                    ...createDefaultTheme(),
                    typography: {
                        ...createDefaultTheme().typography,
                        fontFamily: 'Roboto, Lato, sans-serif',
                        headingFontFamily: 'inherit'
                    }
                },
                globalStyles: {},
                fonts: [
                    {
                        id: 'font_1',
                        name: 'Roboto',
                        fileName: 'Roboto-Regular.woff2',
                        relativePath: 'assets/fonts/Roboto-Regular.woff2',
                        format: 'woff2',
                        weight: '400',
                        style: 'normal',
                        source: 'google-fonts'
                    }
                ]
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('heading', {
                            props: {text: 'Hello', level: 1},
                            styles: {fontFamily: 'Roboto, Lato, sans-serif'}
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async (url) => {
                if (url === 'app-media://project-asset/assets/fonts/Roboto-Regular.woff2') {
                    return {bytes: new Uint8Array([9, 8, 7]), mimeType: 'font/woff2'}
                }
                return null
            }
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';

        expect(htmlText).toContain('https://fonts.googleapis.com/css2?family=Lato&display=swap');
        expect(htmlText).not.toContain('https://fonts.googleapis.com/css2?family=Roboto&display=swap');
        expect(htmlText).not.toContain('https://fonts.googleapis.com/css2?family=sans-serif&display=swap')
    });

    it('exports projects with no fonts without adding Google Fonts links', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('heading', {
                            props: {text: 'Hello', level: 1},
                            styles: {fontFamily: 'sans-serif'}
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';

        expect(htmlText).not.toContain('fonts.googleapis.com/css2')
    });

    it('tailwind export includes only tailwind resources', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'tailwind',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: []
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('./assets/frameworks/tailwind/tailwindcss-browser.js');
        expect(htmlText).toContain('./assets/frameworks/bootstrap-icons/1.13.2/css/bootstrap-icons.min.css');
        expect(htmlText).not.toContain('bootstrap.min.css');
        expect(htmlText).not.toContain('bootstrap.bundle.min.js')
    });

    it('tailwind export renders tailwind-native markup for framework-sensitive blocks', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'tailwind',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('navbar', {
                            props: {usePages: true, brandText: 'Brand', theme: 'navbar-theme-light'},
                            classes: ['navbar', 'navbar-expand-lg']
                        }),
                        createBlock('button', {
                            props: {text: 'CTA', variant: 'btn-primary', size: 'btn-lg'},
                            classes: ['btn']
                        }),
                        createBlock('heading', {
                            props: {text: 'Hero', level: 1, alignment: 'text-center'},
                            classes: ['display-3', 'fw-bold']
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('max-w-6xl');
        expect(htmlText).toContain('inline-flex items-center justify-center rounded-md');
        expect(htmlText).toContain('md:text-5xl');
        expect(htmlText).not.toContain('navbar-expand-lg');
        expect(htmlText).not.toContain('data-bs-toggle=');
        expect(htmlText).not.toContain('class="btn btn-primary"')
    });

    it('rewrites navbar brandImage app-media assets in pages-based navbars', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'bootstrap-5',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('navbar', {
                            props: {
                                usePages: true,
                                brandText: 'Brand',
                                brandImage: 'app-media://project-asset/assets/nav-logo.png',
                                sticky: true
                            },
                            classes: ['navbar', 'navbar-expand-lg', 'navbar-theme-light']
                        })
                    ]
                },
                {
                    id: 'p2',
                    title: 'About',
                    slug: 'about',
                    meta: {},
                    blocks: []
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async (url) => {
                if (url === 'app-media://project-asset/assets/nav-logo.png') {
                    return {bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png'}
                }
                return null
            }
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('src="./assets/nav-logo.png"');
        expect(htmlText).toContain('position-sticky');
        expect(htmlText).toContain('position: sticky');
        expect(htmlText).toContain('z-index: 1030');
        expect(htmlText).not.toContain('app-media://');
        expect(files.some((f) => f.path === 'assets/nav-logo.png')).toBe(true)
    });

    it('preserves navbar font-size for child anchors in tailwind export', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'tailwind',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('navbar', {
                            props: {
                                usePages: true,
                                brandText: 'Brand'
                            },
                            styles: {fontSize: '35px'},
                            classes: ['navbar', 'navbar-expand-lg', 'navbar-theme-light']
                        })
                    ]
                },
                {
                    id: 'p2',
                    title: 'About',
                    slug: 'about',
                    meta: {},
                    blocks: []
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        const styleCss = files.find((f) => f.path === 'styles.css');
        const cssText = styleCss && typeof styleCss.content === 'string' ? styleCss.content : '';

        expect(cssText).toContain('font-size: 35px');
        expect(htmlText).toContain('font-size: 35px');
        expect(htmlText).toContain('href="about.html"')
    });

    it('minifies HTML when minify=true', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [createBlock('paragraph', {props: {text: 'Hello'}})]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            minify: true,
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('</head><body>')
    });

    it('single-page inline export can inline assets as data URLs', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('image', {props: {src: 'app-media://project/a.png', alt: 'A'}})
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            onlyPageId: 'p1',
            inlineCss: true,
            inlineAssets: true,
            resolveAsset: async () => ({bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png'})
        });

        expect(files.some((f) => f.path.startsWith('assets/'))).toBe(false);
        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        expect(htmlText).toContain('data:image/png;base64,')
    });

    it('outputs parseable HTML and contains no editor artifacts', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('container', {
                            props: {'data-block-id': 'x', dataBlockId: 'y', 'data-editor-foo': 'z'},
                            classes: ['container', 'editor-x', 'html-editor-y']
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {resolveAsset: async () => null});
        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';

        const doc = parse(htmlText);
        expect(doc).toBeTruthy();

        expect(htmlText).not.toContain('data-block-id');
        expect(htmlText).not.toContain('data-editor');
        expect(htmlText).not.toContain('html-editor-');
        expect(htmlText).not.toContain('editor-');
        expect(htmlText).not.toContain('canvas-')
    });

    it('includes entrance animation CSS before user custom CSS', async () => {
        const project: ProjectData = {
            customCss: '',
            projectSettings: {
                name: 'Test',
                framework: 'vanilla',
                theme: createDefaultTheme(),
                globalStyles: {}
            },
            pages: [
                {
                    id: 'p1',
                    title: 'Index',
                    slug: 'index',
                    meta: {},
                    blocks: [
                        createBlock('heading', {
                            props: {text: 'Hello'},
                            animation: {preset: 'fade', durationMs: 600, delayMs: 0, easing: 'ease-out'}
                        })
                    ]
                }
            ],
            userBlocks: []
        };

        const files = await exportProject(project, {
            customCss: '.override { opacity: 1; }',
            resolveAsset: async () => null
        });

        const html = files.find((f) => f.path === 'index.html');
        const htmlText = html && typeof html.content === 'string' ? html.content : '';
        const css = files.find((f) => f.path === 'styles.css');
        const cssText = css && typeof css.content === 'string' ? css.content : '';

        expect(htmlText).toContain('amagon-enter-fade');
        expect(htmlText).toContain('--amagon-enter-duration: 600ms');
        expect(cssText).toContain('@keyframes amagon-enter-fade');
        expect(cssText).toContain('.override { opacity: 1; }');

        const animationIndex = cssText.indexOf('@keyframes amagon-enter-fade');
        const customIndex = cssText.indexOf('.override { opacity: 1; }');
        expect(animationIndex).toBeGreaterThan(0);
        expect(customIndex).toBeGreaterThan(animationIndex)
    })
});
