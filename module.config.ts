export const moduleConfig = {
  "manifestVersion": 1,
  "version": "0.1.0",
  "provides": {
    "events": "1.0.0",
    "pages": "1.1.0",
    "access": "1.0.0"
  },
  "name": "web",
  "description": "Chrona's web page: today, conversations and apps; its data API at /api/web makes routed calls for the user.",
  "entry": "web-entry.ts",
  "keepAlive": true,
  "listen": [
    "/",
    "/api/web"
  ],
  "publicListen": [
    "/",
    "/api/web"
  ],
  "effects": [],
  "admin": true,
  "uses": [
    "*"
  ],
  "tools": [
    {
      "name": "publish",
      "contract": "events",
      "agentTool": false,
      "description": "Deliver an ephemeral event from the calling module to connected Web sessions.",
      "visibility": [
        "modules"
      ],
      "idempotent": true,
      "parameters": {
        "type": "object",
        "properties": {
          "topic": {
            "type": "string",
            "description": "Topic from 1 to 120 characters."
          },
          "payload": {
            "type": "object",
            "properties": {},
            "additionalProperties": true
          },
          "invalidate": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "topic"
        ]
      },
      "output": {
        "type": "object",
        "properties": {
          "subscribers": {
            "type": "integer"
          }
        },
        "required": [
          "subscribers"
        ],
        "additionalProperties": false
      }
    },
    {
      "name": "today",
      "contract": "pages",
      "description": "The web application's overview, shared with owner clients.",
      "visibility": [
        "kernel",
        "owner",
        "modules"
      ],
      "idempotent": true,
      "output": {
        "type": "object",
        "properties": {
          "generatedAt": {
            "type": "string"
          },
          "approvals": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "title": {
                  "type": "string"
                },
                "status": {
                  "type": "string"
                },
                "createdAt": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "title",
                "status",
                "createdAt"
              ],
              "additionalProperties": true
            }
          },
          "scheduleAvailable": {
            "type": "boolean"
          },
          "notificationsAvailable": {
            "type": "boolean"
          },
          "upcoming": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "label": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "at": {
                  "type": "string"
                }
              },
              "required": [
                "label",
                "at"
              ],
              "additionalProperties": true
            }
          },
          "updates": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "moduleId": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "title": {
                  "type": "string"
                },
                "body": {
                  "type": "string"
                },
                "feedback": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "createdAt": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "moduleId",
                "title",
                "body",
                "feedback",
                "createdAt"
              ],
              "additionalProperties": true
            }
          },
          "apps": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": true
            }
          },
          "problems": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": true
            }
          },
          "sessions": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "title": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "status": {
                  "type": "string"
                },
                "lastActivityAt": {
                  "type": "string"
                }
              },
              "required": [
                "title",
                "status",
                "lastActivityAt"
              ],
              "additionalProperties": true
            }
          },
          "health": {
            "type": "object",
            "properties": {
              "provider": {
                "type": "object",
                "properties": {
                  "available": {
                    "type": "boolean"
                  }
                },
                "required": [
                  "available"
                ],
                "additionalProperties": true
              }
            },
            "required": [
              "provider"
            ],
            "additionalProperties": true
          }
        },
        "required": [
          "generatedAt",
          "approvals",
          "upcoming",
          "updates",
          "apps",
          "problems",
          "sessions",
          "health"
        ],
        "additionalProperties": false
      },
      "parameters": {
        "type": "object",
        "properties": {}
      }
    },
    {
      "name": "remote-entry",
      "contract": "access",
      "description": "Open or close the password-protected loopback Web entry for Device Access.",
      "visibility": [
        "modules"
      ],
      "agentTool": false,
      "agentCallable": false,
      "idempotent": true,
      "parameters": {
        "type": "object",
        "properties": {
          "origin": {
            "type": [
              "string",
              "null"
            ]
          },
          "cloudflare": {
            "type": "boolean"
          }
        },
        "required": [
          "origin"
        ]
      },
      "output": {
        "type": "object",
        "properties": {
          "port": {
            "type": [
              "number",
              "null"
            ]
          }
        },
        "required": [
          "port"
        ],
        "additionalProperties": false
      }
    },
    {
      "name": "cloudflare-entry",
      "contract": "access",
      "description": "Open or close the loopback Web entry for Device Access Cloudflare configuration without recording the origin input.",
      "visibility": [
        "modules"
      ],
      "agentCallable": false,
      "idempotent": true,
      "retainInput": false,
      "parameters": {
        "type": "object",
        "properties": {
          "origin": {
            "type": [
              "string",
              "null"
            ]
          }
        },
        "required": [
          "origin"
        ]
      },
      "output": {
        "type": "object",
        "properties": {
          "port": {
            "type": [
              "number",
              "null"
            ]
          }
        },
        "required": [
          "port"
        ],
        "additionalProperties": false
      }
    },
    {
      "name": "page-set",
      "contract": "pages",
      "agentCallable": false,
      "agentTool": false,
      "output": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "revision": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "revision"
        ],
        "additionalProperties": false
      },
      "description": "Register an executable React component and its scoped stylesheet for the active application version.",
      "visibility": [
        "modules"
      ],
      "idempotent": true,
      "parameters": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "description": "Page slug, e.g. main"
          },
          "title": {
            "type": "string"
          },
          "layout": {
            "type": "string",
            "enum": [
              "document",
              "workspace"
            ],
            "description": "document: centered max-width 64rem and padding; workspace: full main width without padding, still inside host navigation. Only shared Workspace computes remaining viewport height; arbitrary components must size themselves. Avoid fixed 900px/100vh assumptions. See web.catalog and UI-DEVELOPMENT.md."
          },
          "content": {
            "type": "object",
            "properties": {
              "tool": {
                "type": "string"
              }
            },
            "required": [
              "tool"
            ],
            "additionalProperties": false,
            "description": "Own visible tool accepting {ref}, returning null or {base64,mime} for bounded raster images; see web.catalog."
          },
          "transfer": {
            "type": "object",
            "properties": {
              "tool": {
                "type": "string"
              }
            },
            "required": [
              "tool"
            ],
            "additionalProperties": false,
            "description": "Own module-only tool issuing an authenticated file transfer grant for {action, ref, name?, mime?}."
          },
          "javascript": {
            "type": "string",
            "description": "Module-authored ESM up to 256 KiB with a default React component. Imports may reference the browser import map or registered dependency files."
          },
          "css": {
            "type": "string"
          },
          "surface": {
            "type": "string",
            "enum": [
              "page",
              "modal",
              "inline"
            ],
            "description": "Defaults to page. Use page for apps.tab. Modal surfaces open separately. Inline surfaces render in a matching host slot."
          },
          "match": {
            "description": "apps.tab contributes a page tab at /apps?tab=<module>/<id> and requires surface page or omission.",
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "slot": {
                    "type": "string",
                    "enum": [
                      "files.open"
                    ]
                  },
                  "extensions": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  "modes": {
                    "type": "array",
                    "items": {
                      "type": "string",
                      "enum": [
                        "preview",
                        "edit"
                      ]
                    }
                  }
                },
                "required": [
                  "slot",
                  "extensions",
                  "modes"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "slot": {
                    "type": "string",
                    "enum": [
                      "chat.markdown-code"
                    ]
                  },
                  "language": {
                    "type": "string"
                  }
                },
                "required": [
                  "slot",
                  "language"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "slot": {
                    "type": "string",
                    "enum": [
                      "chat.tool-result"
                    ]
                  },
                  "tool": {
                    "type": "string"
                  }
                },
                "required": [
                  "slot",
                  "tool"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "slot": {
                    "type": "string",
                    "enum": [
                      "chat.commands"
                    ]
                  },
                  "command": {
                    "type": "string",
                    "description": "2-41 lowercase letters, digits or hyphens, beginning with a letter"
                  },
                  "conversationAction": {
                    "type": "boolean"
                  }
                },
                "required": [
                  "slot",
                  "command"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "slot": {
                    "type": "string",
                    "enum": [
                      "chat.conversation-actions",
                      "chat.file-preview",
                      "chat.markdown-table",
                      "chat.composer-footer",
                      "chat.turn-footer",
                      "chat.model-output-footer",
                      "chat.floating-actions",
                      "workspace.sidebar",
                      "files.workspace",
                      "apps.tab",
                      "apps.home"
                    ]
                  }
                },
                "required": [
                  "slot"
                ],
                "additionalProperties": false
              }
            ]
          },
          "vendorCss": {
            "type": "string",
            "description": "Bundled dependency stylesheet scoped by Web."
          },
          "vendorJavascript": {
            "type": "object",
            "properties": {},
            "additionalProperties": true,
            "description": "Dependency ESM indexed by SDK-generated vendor filenames. Web validates filenames and JavaScript strings before registration."
          },
          "props": {
            "type": "object",
            "properties": {},
            "additionalProperties": true
          },
          "tools": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": {
            "type": "string",
            "description": "Default display description, at most 160 characters."
          },
          "localizations": {
            "type": "object",
            "description": "Optional title and description overrides by Web language, at most 80 and 160 characters respectively.",
            "properties": {
              "en": {
                "type": "object",
                "properties": {
                  "title": {
                    "type": "string"
                  },
                  "description": {
                    "type": "string"
                  }
                },
                "additionalProperties": false
              },
              "zh-CN": {
                "type": "object",
                "properties": {
                  "title": {
                    "type": "string"
                  },
                  "description": {
                    "type": "string"
                  }
                },
                "additionalProperties": false
              }
            },
            "additionalProperties": false
          },
          "icon": {
            "type": "string",
            "description": "Lowercase application icon slug, at most 41 characters."
          }
        },
        "required": [
          "id",
          "title",
          "javascript"
        ]
      }
    },
    {
      "name": "page-remove",
      "contract": "pages",
      "agentCallable": false,
      "agentTool": false,
      "output": {
        "type": "object",
        "properties": {
          "removed": {
            "type": "boolean"
          }
        },
        "required": [
          "removed"
        ],
        "additionalProperties": false
      },
      "description": "Remove one of the calling app's pages.",
      "visibility": [
        "modules"
      ],
      "idempotent": true,
      "parameters": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          }
        },
        "required": [
          "id"
        ]
      }
    },
    {
      "name": "pages",
      "contract": "pages",
      "agentTool": false,
      "output": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "title": {
                  "type": "string"
                },
                "updatedAt": {
                  "type": "string"
                },
                "description": {
                  "type": "string",
                  "description": "Display description, at most 160 characters."
                },
                "icon": {
                  "type": "string",
                  "description": "Lowercase application icon slug, at most 41 characters."
                }
              },
              "required": [
                "id",
                "title",
                "updatedAt"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "items"
        ],
        "additionalProperties": false
      },
      "description": "The calling app's registered pages.",
      "visibility": [
        "modules"
      ],
      "idempotent": true,
      "parameters": {
        "type": "object",
        "properties": {},
        "required": []
      }
    },
    {
      "name": "catalog",
      "contract": "pages",
      "output": {
        "type": "object",
        "properties": {
          "runtime": {
            "type": "string"
          },
          "components": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "rules": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "sdk": {
            "type": "object",
            "properties": {
              "buildPageJs": {
                "type": "string"
              },
              "buildPageDts": {
                "type": "string"
              },
              "webUiDts": {
                "type": "string"
              },
              "runtimeImports": {
                "type": "object",
                "additionalProperties": {
                  "type": "string"
                }
              }
            },
            "required": [
              "buildPageJs",
              "buildPageDts",
              "webUiDts",
              "runtimeImports"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "runtime",
          "components",
          "rules"
        ],
        "additionalProperties": false
      },
      "description": "Discover shared component props/events, UI development rules, and (when sdk: true) the active Web page builder and TypeScript declarations.",
      "visibility": [
        "modules"
      ],
      "idempotent": true,
      "parameters": {
        "type": "object",
        "properties": {
          "sdk": {
            "type": "boolean",
            "description": "When true, include active build-page.js, build-page.d.ts, web-ui.d.ts and runtimeImports for authoring workspaces."
          }
        },
        "required": []
      }
    }
  ],
  "content": true,
  "data": {
    "schema": 2,
    "migrate": "migrate-storage.ts"
  },
  "tests": [
    "test.ts"
  ],
  "metadata": {
    "schema": 1,
    "title": "Web",
    "titleZh": "网页界面",
    "description": "在浏览器中访问 Chrona 应用、设置和活动。",
    "descriptionEn": "Open the Chrona browser interface for apps, settings, and activity.",
    "category": "Core",
    "categoryZh": "核心组件",
    "icon": "globe"
  }
};
