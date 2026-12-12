import { EditorState } from '../../../components/content-editor/editor-state';
import { Component, inject } from '@angular/core';
import { AboutService } from '../../../services/about.service';
import { Router } from '@angular/router';
import { AboutContent } from '../../../models/data-models';
import { AboutFormComponent } from '../../../components/about-form/about-form.component';

@Component({
  selector: 'app-create-about-content',
  standalone: true,
  imports: [AboutFormComponent],
  templateUrl: './create-about-content.component.html',
  styleUrl: './create-about-content.component.css',
})
export class CreateAboutContentComponent {
  private readonly aboutService = inject(AboutService);
  readonly state = new EditorState();
  private readonly router = inject(Router);

  createContent(content: AboutContent) {
    return this.state.save(() => this.aboutService.createAboutContent(content), () => this.goBack());
  }

  goBack() {
    this.router.navigate(['/about']);
  }
}
