class WebSimExplorer {
    constructor() {
        console.log('WebSimExplorer: Initializing application');
        this.currentUser = null;
        this.currentProject = null;
        this.currentRevision = null;
        this.conversationHistory = [];
        this.userProjects = [];
        
        this.init();
    }

    async init() {
        console.log('WebSimExplorer: init() started');
        await this.loadCurrentUser();
        this.setupEventListeners();
        await this.loadUserProjects();
        console.log('WebSimExplorer: init() finished');
    }

    async loadCurrentUser() {
        console.log('WebSimExplorer: Loading current user...');
        try {
            this.currentUser = await window.websim.getUser();
            console.log('WebSimExplorer: Current user loaded:', this.currentUser);
            this.updateUserInfo();
        } catch (error) {
            console.error('WebSimExplorer: Failed to load user:', error);
        }
    }

    updateUserInfo() {
        console.log('WebSimExplorer: Updating user info display for', this.currentUser?.username);
        const userInfo = document.getElementById('userInfo');
        if (this.currentUser) {
            userInfo.innerHTML = `
                <img src="https://images.websim.com/avatar/${this.currentUser.username}" 
                     alt="${this.currentUser.username}" 
                     style="width: 32px; height: 32px; border-radius: 50%; margin-right: 0.5rem;">
                <span>@${this.currentUser.username}</span>
            `;
        }
    }

    setupEventListeners() {
        console.log('WebSimExplorer: Setting up event listeners');
        // Load project button
        document.getElementById('loadProject').addEventListener('click', () => {
            this.loadProjectFromInput();
        });

        // Enter key for project input
        document.getElementById('projectInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.loadProjectFromInput();
            }
        });

        // Project filter
        document.getElementById('projectFilter').addEventListener('input', (e) => {
            this.filterProjects(e.target.value);
        });

        // Chat functionality
        document.getElementById('sendMessage').addEventListener('click', () => {
            this.sendChatMessage();
        });

        document.getElementById('chatInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendChatMessage();
            }
        });

        // Fullscreen button
        document.getElementById('fullscreenBtn').addEventListener('click', () => {
            this.toggleFullscreen();
        });
    }

    async loadUserProjects() {
        if (!this.currentUser) {
            console.log('WebSimExplorer: Cannot load user projects, no user logged in.');
            return;
        }

        console.log(`WebSimExplorer: Loading projects for user ${this.currentUser.username}`);
        try {
            const url = `/api/v1/users/${this.currentUser.username}/projects?first=50`;
            console.log('WebSimExplorer: Fetching user projects from', url);
            const response = await fetch(url);
            const data = await response.json();
            console.log('WebSimExplorer: Received user projects data:', data);
            
            this.userProjects = data.projects.data;
            this.renderProjectsList();
        } catch (error) {
            console.error('WebSimExplorer: Failed to load user projects:', error);
            this.showError('Failed to load your projects');
        }
    }

    renderProjectsList() {
        console.log(`WebSimExplorer: Rendering projects list with ${this.userProjects.length} projects.`);
        const projectsList = document.getElementById('projectsList');
        
        if (this.userProjects.length === 0) {
            projectsList.innerHTML = '<div class="loading">No projects found</div>';
            return;
        }

        projectsList.innerHTML = this.userProjects.map(item => `
            <div class="project-item" data-project-id="${item.project.id}">
                <h4>${item.project.title || 'Untitled Project'}</h4>
                <p>${item.project.description || 'No description'}</p>
                <small>Updated: ${new Date(item.project.updated_at).toLocaleDateString()}</small>
            </div>
        `).join('');

        // Add click handlers
        projectsList.querySelectorAll('.project-item').forEach(item => {
            item.addEventListener('click', () => {
                const projectId = item.dataset.projectId;
                console.log('WebSimExplorer: Project item clicked, loading project ID:', projectId);
                this.loadProject(projectId);
                
                // Update active state
                projectsList.querySelectorAll('.project-item').forEach(p => p.classList.remove('active'));
                item.classList.add('active');
            });
        });
    }

    filterProjects(query) {
        console.log('WebSimExplorer: Filtering projects with query:', query);
        const items = document.querySelectorAll('.project-item');
        const searchTerm = query.toLowerCase();

        items.forEach(item => {
            const title = item.querySelector('h4').textContent.toLowerCase();
            const description = item.querySelector('p').textContent.toLowerCase();
            
            if (title.includes(searchTerm) || description.includes(searchTerm)) {
                item.style.display = 'block';
            } else {
                item.style.display = 'none';
            }
        });
    }

    async loadProjectFromInput() {
        const input = document.getElementById('projectInput');
        const value = input.value.trim();
        console.log('WebSimExplorer: Loading project from input value:', value);
        
        if (!value) return;

        let projectId = value;
        
        // Extract project ID from URL
        if (value.includes('websim.com')) {
            console.log('WebSimExplorer: Input is a URL, attempting to parse.');
            const urlMatch = value.match(/\/p\/([a-z0-9_-]{20})/);
            if (urlMatch) {
                projectId = urlMatch[1];
                console.log('WebSimExplorer: Extracted project ID from /p/ URL:', projectId);
            } else {
                // Try slug format
                const slugMatch = value.match(/websim\.com\/(@[^\/]+)\/([^\/]+)/);
                if (slugMatch) {
                    const username = slugMatch[1].substring(1);
                    const slug = slugMatch[2];
                    console.log(`WebSimExplorer: Extracted username (${username}) and slug (${slug}) from URL.`);
                    projectId = await this.getProjectIdFromSlug(username, slug);
                } else {
                    console.log('WebSimExplorer: URL format not recognized.');
                }
            }
        }

        if (projectId) {
            console.log('WebSimExplorer: Final project ID resolved:', projectId);
            await this.loadProject(projectId);
            input.value = '';
        } else {
            console.error('WebSimExplorer: Could not resolve project ID from input.');
            this.showError('Invalid WebSim URL or project ID');
        }
    }

    async getProjectIdFromSlug(username, slug) {
        console.log(`WebSimExplorer: Getting project ID from slug: user=${username}, slug=${slug}`);
        try {
            const url = `/api/v1/users/${username}/slugs/${slug}`;
            console.log('WebSimExplorer: Fetching project from slug at', url);
            const response = await fetch(url);
            const data = await response.json();
            console.log('WebSimExplorer: Received project from slug:', data);
            return data.project.id;
        } catch (error) {
            console.error('WebSimExplorer: Failed to get project from slug:', error);
            return null;
        }
    }

    async loadProject(projectId) {
        console.log('WebSimExplorer: Loading project with ID:', projectId);
        try {
            // Load project details
            const projectUrl = `/api/v1/projects/${projectId}`;
            console.log('WebSimExplorer: Fetching project details from', projectUrl);
            const projectResponse = await fetch(projectUrl);
            const projectData = await projectResponse.json();
            console.log('WebSimExplorer: Received project data:', projectData);
            
            this.currentProject = projectData.project;
            this.currentRevision = projectData.project_revision;

            // Load project revisions
            const revisionsUrl = `/api/v1/projects/${projectId}/revisions?first=50`;
            console.log('WebSimExplorer: Fetching project revisions from', revisionsUrl);
            const revisionsResponse = await fetch(revisionsUrl);
            const revisionsData = await revisionsResponse.json();
            console.log('WebSimExplorer: Received revisions data:', revisionsData);

            this.renderProjectInfo(revisionsData.revisions.data);
            this.showProjectPanel();
            
            // Load the latest version in iframe
            if (this.currentRevision) {
                this.loadProjectInViewer(projectId, this.currentRevision.version);
            }

        } catch (error) {
            console.error('WebSimExplorer: Failed to load project:', error);
            this.showError('Failed to load project');
        }
    }

    renderProjectInfo(revisions) {
        console.log('WebSimExplorer: Rendering project info and versions list.');
        const projectInfo = document.getElementById('projectInfo');
        const projectTitle = document.getElementById('projectTitle');
        const projectAuthor = document.getElementById('projectAuthor');
        const projectDate = document.getElementById('projectDate');
        const projectDescription = document.getElementById('projectDescription');
        const versionsList = document.getElementById('versionsList');

        projectTitle.textContent = this.currentProject.title || 'Untitled Project';
        projectAuthor.innerHTML = `
            <img src="https://images.websim.com/avatar/${this.currentProject.created_by.username}" 
                 alt="${this.currentProject.created_by.username}" 
                 style="width: 20px; height: 20px; border-radius: 50%; margin-right: 0.5rem;">
            @${this.currentProject.created_by.username}
        `;
        projectDate.textContent = new Date(this.currentProject.created_at).toLocaleDateString();
        projectDescription.textContent = this.currentProject.description || 'No description available';

        // Render versions
        console.log(`WebSimExplorer: Rendering ${revisions.length} versions.`);
        versionsList.innerHTML = revisions.map(item => {
            const revision = item.project_revision;
            const site = item.site;
            
            return `
                <div class="version-item ${revision.id === this.currentRevision?.id ? 'active' : ''}" 
                     data-version="${revision.version}" 
                     data-revision-id="${revision.id}">
                    <div class="version-header">
                        <span class="version-number">Version ${revision.version}</span>
                        <span class="version-date">${new Date(revision.created_at).toLocaleDateString()}</span>
                    </div>
                    <div class="version-prompt">${site?.prompt?.text || 'No prompt available'}</div>
                </div>
            `;
        }).join('');

        // Add click handlers for versions
        versionsList.querySelectorAll('.version-item').forEach(item => {
            item.addEventListener('click', () => {
                const version = parseInt(item.dataset.version);
                const revisionId = item.dataset.revisionId;
                console.log(`WebSimExplorer: Version item clicked. Version: ${version}, Revision ID: ${revisionId}`);
                
                this.loadProjectInViewer(this.currentProject.id, version);
                this.setActiveVersion(revisionId);
                
                // Update active state
                versionsList.querySelectorAll('.version-item').forEach(v => v.classList.remove('active'));
                item.classList.add('active');
            });
        });
    }

    showProjectPanel() {
        console.log('WebSimExplorer: Displaying project info panel.');
        document.getElementById('welcomeState').style.display = 'none';
        document.getElementById('projectInfo').style.display = 'block';
    }

    loadProjectInViewer(projectId, version) {
        console.log(`WebSimExplorer: Loading project viewer for project ${projectId}, version ${version}`);
        const iframe = document.getElementById('projectViewer');
        const iframeContainer = document.getElementById('iframeContainer');
        const viewerTitle = document.getElementById('viewerTitle');
        
        const username = this.currentProject.created_by.username;
        const slug = this.currentProject.slug;

        let iframeSrc;
        if (username && slug) {
            iframeSrc = `https://@${username}--${slug}.on.websim.com`;
            console.log('WebSimExplorer: Loading viewer from published URL:', iframeSrc);
        } else {
            // Fallback for projects without a slug
            iframeSrc = `/api/v1/projects/${projectId}/revisions/${version}/html`;
            console.log('WebSimExplorer: Loading viewer from revision HTML URL:', iframeSrc);
        }
        iframe.src = iframeSrc;
        
        viewerTitle.textContent = `${this.currentProject.title || 'Project'} - Version ${version}`;
        
        iframeContainer.style.display = 'block';
    }

    setActiveVersion(revisionId) {
        // Find and set the current revision
        // This would be used for AI context
        console.log('WebSimExplorer: Setting active revision ID to:', revisionId);
        this.currentRevisionId = revisionId;
    }

    async sendChatMessage() {
        const chatInput = document.getElementById('chatInput');
        const message = chatInput.value.trim();
        
        if (!message) return;

        console.log('WebSimExplorer: Sending chat message:', message);
        // Add user message to chat
        this.addChatMessage(message, 'user');
        chatInput.value = '';

        // Get AI response
        try {
            const context = this.buildChatContext();
            const aiResponse = await this.getAIResponse(message, context);
            console.log('WebSimExplorer: Received AI response:', aiResponse);
            this.addChatMessage(aiResponse, 'ai');
        } catch (error) {
            console.error('WebSimExplorer: Failed to get AI response:', error);
            this.addChatMessage('Sorry, I encountered an error. Please try again.', 'ai');
        }
    }

    addChatMessage(message, type) {
        console.log(`WebSimExplorer: Adding ${type} message to chat UI: "${message.substring(0, 50)}..."`);
        const chatMessages = document.getElementById('chatMessages');
        const messageDiv = document.createElement('div');
        messageDiv.className = `${type}-message`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = message;
        
        messageDiv.appendChild(contentDiv);
        chatMessages.appendChild(messageDiv);
        
        // Scroll to bottom
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    buildChatContext() {
        const contextType = document.getElementById('contextSelect').value;
        let context = '';
        console.log('WebSimExplorer: Building chat context with type:', contextType);

        if (this.currentProject) {
            context += `Project: ${this.currentProject.title || 'Untitled'}\n`;
            context += `Description: ${this.currentProject.description || 'No description'}\n`;
            context += `Author: ${this.currentProject.created_by.username}\n`;
            context += `Created: ${new Date(this.currentProject.created_at).toLocaleDateString()}\n\n`;
        }

        if (contextType === 'version' && this.currentRevision) {
            context += `Current Version: ${this.currentRevision.version}\n`;
            context += `Version Created: ${new Date(this.currentRevision.created_at).toLocaleDateString()}\n`;
        }
        
        console.log('WebSimExplorer: Built context:', context);
        return context;
    }

    async getAIResponse(message, context) {
        console.log('WebSimExplorer: Getting AI response.');
        const newMessage = {
            role: "user",
            content: message,
        };
        
        this.conversationHistory.push(newMessage);
        this.conversationHistory = this.conversationHistory.slice(-10);

        const systemMessage = {
            role: "system",
            content: `You are a helpful assistant analyzing WebSim projects. Here's the context about the current project:

${context}

Help the user understand the project, its code, evolution, and answer any questions they have about it.`
        };

        const messagesToSend = [
            systemMessage,
            ...this.conversationHistory,
        ];

        console.log('WebSimExplorer: Sending messages to AI:', messagesToSend);

        const completion = await websim.chat.completions.create({
            messages: messagesToSend,
        });

        const response = completion.content;
        this.conversationHistory.push(completion);
        
        return response;
    }

    toggleFullscreen() {
        const iframe = document.getElementById('projectViewer');
        
        if (!document.fullscreenElement) {
            console.log('WebSimExplorer: Entering fullscreen.');
            iframe.requestFullscreen().catch(err => {
                console.error('WebSimExplorer: Error attempting to enable fullscreen:', err);
            });
        } else {
            console.log('WebSimExplorer: Exiting fullscreen.');
            document.exitFullscreen();
        }
    }

    showError(message) {
        console.error('WebSimExplorer: Displaying error to user:', message);
        // Simple error display - could be enhanced with a toast system
        alert(message);
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    new WebSimExplorer();
});